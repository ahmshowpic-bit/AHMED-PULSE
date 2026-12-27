// Trader system — Firebase-bound phase-1 functions.
// Dependencies are INJECTED from the existing panel firebase.js exports
// (auth, googleProvider, signInWithPopup, db, ref, get, set, update, push,
// serverTimestamp) so connection settings (firebase.ts/firebase.js) stay
// untouched and this module can be unit-tested with fakes.
//
// Google-account recovery (Ahmed, 27 Dec 2026): the trader signs in with
// Google; shopId === his Google UID; users/{uid} points at the shop.
// Delete/reinstall + sign in with the same Google account => same uid =>
// ensureTraderShop() finds the existing shop and returns it as-is.
// Employees also use Google sign-in (recommended, same recovery property),
// then join a shop by its join code; owner activates them.

import {
  DEFAULT_PERMISSIONS, DEFAULT_MEMBER_PERMISSIONS, makeJoinCode,
  normalizeJoinCode, isValidJoinCode, normalizeMemberPermissions,
  canSell, canPurchase, memberPermissions, deviceStatusAfterReview,
  findDeviceByImei,
  paths, validateSale, validatePurchase, validatePurchaseCost, validateProduct, findImageField,
} from './trader-core.js';

export function createTraderApi(fb) {
  const { auth, googleProvider, signInWithPopup, db, ref, get, set, update, push, serverTimestamp } = fb;
  const rootRef = () => ref(db);
  const read = async (path) => (await get(ref(db, path))).val();

  async function signInWithGoogle() {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user; // { uid, email, displayName }
  }

  // Trader entry point after Google sign-in. Idempotent:
  // - returning trader (incl. after reinstall): returns existing shop.
  // - first time: creates shop keyed to his Google UID + join code.
  async function ensureTraderShop(user, { shopName, activity } = {}) {
    if (!user?.uid) throw new Error('Google sign-in required');
    const existingUser = await read(paths.user(user.uid));
    if (existingUser?.shopId) {
      const profile = await read(paths.profile(existingUser.shopId));
      if (profile) return { shopId: existingUser.shopId, profile, created: false };
    }
    if (!shopName) return { shopId: null, profile: null, created: false, needsShopName: true };

    const shopId = user.uid; // v1: one shop per trader Google account
    const joinCode = makeJoinCode();
    const profile = {
      shopName, activity: activity || '', ownerUid: user.uid,
      ownerEmail: user.email || '', joinCode, createdAt: serverTimestamp(),
      plan: 'trial', activeUntil: null,
    };
    // Single multi-path update: user link + profile + owner membership +
    // permissions + join code land atomically (rules draft mirrors this).
    await update(rootRef(), {
      [paths.user(user.uid)]: { shopId, role: 'owner', name: user.displayName || '', email: user.email || '' },
      [paths.profile(shopId)]: profile,
      [paths.member(shopId, user.uid)]: {
        name: user.displayName || '', email: user.email || '',
        role: 'owner', active: true, joinedAt: serverTimestamp(),
        permissions: { sales: true, purchasing: true, enterCost: true, viewCost: true },
      },
      [paths.permissions(shopId)]: { ...DEFAULT_PERMISSIONS },
      [paths.joinCode(joinCode)]: { shopId },
    });
    return { shopId, profile, created: true };
  }

  // Employee entry: Google sign-in (recoverable identity), then shop code.
  // Creates a PENDING membership (active:false); owner activates from panel.
  // Reinstall + same Google account => same uid => membership found again.
  async function joinShopAsSales(user, codeInput) {
    if (!user?.uid) throw new Error('Google sign-in required');
    if (!isValidJoinCode(codeInput)) throw new Error('invalid join code');
    const existingUser = await read(paths.user(user.uid));
    if (existingUser?.shopId) {
      const member = await read(paths.member(existingUser.shopId, user.uid));
      if (member?.role === 'owner') throw new Error('owner cannot join own shop as sales');
      if (member) return { shopId: existingUser.shopId, member, created: false };
    }
    const codeRecord = await read(paths.joinCode(codeInput));
    if (!codeRecord?.shopId) throw new Error('join code not found');
    const shopId = codeRecord.shopId;
    if (shopId === user.uid) throw new Error('owner cannot join own shop as sales');
    const member = {
      name: user.displayName || '', email: user.email || '',
      role: 'sales', active: false, targetMonthly: 0, joinedAt: serverTimestamp(),
      permissions: { ...DEFAULT_MEMBER_PERMISSIONS }, // sales only; owner grants purchasing
    };
    await update(rootRef(), {
      [paths.user(user.uid)]: { shopId, role: 'sales', name: member.name, email: member.email },
      [paths.member(shopId, user.uid)]: member,
    });
    return { shopId, member, created: true, pendingActivation: true };
  }

  // Owner-only actions (enforced by rules: auth.uid === shopId).
  async function setMemberActive(shopId, memberUid, active) {
    await set(ref(db, `${paths.member(shopId, memberUid)}/active`), !!active);
  }
  async function setMemberTarget(shopId, memberUid, targetMonthly) {
    await set(ref(db, `${paths.member(shopId, memberUid)}/targetMonthly`), targetMonthly | 0);
  }
  async function setPermissions(shopId, permissions) {
    await set(ref(db, paths.permissions(shopId)), { ...DEFAULT_PERMISSIONS, ...permissions });
  }
  // Rotate join code: old code stops working immediately.
  async function rotateJoinCode(shopId, oldCode) {
    const joinCode = makeJoinCode();
    await update(rootRef(), {
      [paths.joinCode(oldCode)]: null,
      [paths.joinCode(joinCode)]: { shopId },
      [`${paths.profile(shopId)}/joinCode`]: joinCode,
    });
    return joinCode;
  }

  // Product write split: public-to-team fields vs owner-only cost/profit.
  async function saveProduct(shopId, productId, product, priv) {
    const err = validateProduct(product); // text + details only, no photos
    if (err) throw new Error(err);
    const id = productId || push(ref(db, paths.products(shopId))).key;
    // Server-level hide: visibleToSales=false routes the product to the
    // owner-only productsHidden node and removes it from products, so it
    // never reaches employee devices (rules mirror this split).
    const hidden = product.visibleToSales === false;
    const updates = hidden
      ? { [paths.productHidden(shopId, id)]: product, [paths.product(shopId, id)]: null }
      : { [paths.product(shopId, id)]: product, [paths.productHidden(shopId, id)]: null };
    if (priv) updates[paths.productPrivate(shopId, id)] = priv; // {cost, profit}
    await update(rootRef(), updates);
    return id;
  }

  // Sale of ONE specific device, recorded by the seller under his own uid.
  // The device must exist and be available; it flips to sold atomically
  // with the sale record, so stock (count of available devices) drops by
  // exactly that device. Indexed under salesBySeller for the seller's log.
  async function recordSale(shopId, sellerUid, sale) {
    if (sellerUid !== shopId) {
      const member = await read(paths.member(shopId, sellerUid));
      if (!canSell(member)) throw new Error('sales permission required');
    }
    const full = { ...sale, sellerUid, createdAt: serverTimestamp() };
    const err = validateSale(full, sellerUid);
    if (err) throw new Error(err);
    const device = await read(paths.device(shopId, full.deviceId));
    if (!device) throw new Error('device not found');
    if (device.status !== 'available') throw new Error('device not available');
    full.productId = device.productId || null;
    full.model = device.model || '';
    const saleId = push(ref(db, paths.sales(shopId))).key;
    await update(rootRef(), {
      [`${paths.sales(shopId)}/${saleId}`]: full,
      [`${paths.salesBySeller(shopId, sellerUid)}/${saleId}`]: full,
      [`${paths.device(shopId, full.deviceId)}/status`]: 'sold',
      [`${paths.device(shopId, full.deviceId)}/soldBy`]: sellerUid,
      [`${paths.device(shopId, full.deviceId)}/saleId`]: saleId,
      [`${paths.device(shopId, full.deviceId)}/soldAt`]: serverTimestamp(),
    });
    return saleId;
  }

  // Owner grants/revokes per-employee permissions (sales/purchasing/cost).
  async function setMemberPermissions(shopId, memberUid, permissions) {
    await set(ref(db, `${paths.member(shopId, memberUid)}/permissions`),
      normalizeMemberPermissions(permissions));
  }

  // Purchase of ONE device at its own price (Ahmed, 27 Dec 2026: no
  // quantity, no batch), recorded by an employee WITH purchasing
  // permission (rules enforce the same). Creates the individual device
  // record linked to the purchase: status 'pending' (not counted in
  // stock) until owner approval flips it to 'available';
  // settings.purchaseApproval = 'auto' approves immediately (device flip
  // applied by applyApprovedPurchases from the owner client).
  // The device's purchase price, when entered, goes to the owner-only
  // purchasesPrivate node and requires an explicit enterCost grant; it is
  // never on the purchase/device records the team can read.
  async function recordPurchase(shopId, buyerUid, purchase, cost) {
    const member = await read(paths.member(shopId, buyerUid));
    const isOwner = buyerUid === shopId;
    if (!isOwner && !canPurchase(member)) {
      throw new Error('purchasing permission required');
    }
    const full = {
      model: String(purchase?.model || '').trim(),
      productId: purchase?.productId || null,
      imei: String(purchase?.imei || '').trim(),
      serial: String(purchase?.serial || '').trim(),
      condition: purchase?.condition || '',
      notes: purchase?.notes || '',
      supplierNote: purchase?.supplierNote || '',
      buyerUid, createdAt: serverTimestamp(), stockApplied: false,
    };
    if (purchase?.qty != null) full.qty = purchase.qty; // rejected by validator
    const imgField = findImageField(purchase);
    if (imgField) full[imgField] = purchase[imgField]; // rejected by validator
    const err = validatePurchase(full, buyerUid) || validatePurchaseCost(cost);
    if (err) throw new Error(err);
    delete full.qty;
    for (const f of ['image','imagePublicId','photo','photoURL','imageUrl','images']) delete full[f];
    if (cost && !isOwner && !memberPermissions(member).enterCost) {
      throw new Error('enterCost permission required to record purchase cost');
    }
    if (full.imei || full.serial) {
      const devices = await read(paths.devices(shopId)) || {};
      if (findDeviceByImei(devices, full.imei || full.serial)) {
        throw new Error('device with this IMEI/serial already exists');
      }
    }
    const settings = await read(`${paths.shop(shopId)}/settings`);
    full.status = (isOwner || settings?.purchaseApproval === 'auto')
      ? 'approved' : 'pending';
    const purchaseId = push(ref(db, paths.purchases(shopId))).key;
    const deviceId = push(ref(db, paths.devices(shopId))).key;
    full.deviceId = deviceId;
    const device = {
      model: full.model, productId: full.productId,
      imei: full.imei, serial: full.serial, condition: full.condition,
      notes: full.notes, purchaseId, addedBy: buyerUid,
      status: 'pending', createdAt: serverTimestamp(),
    };
    const updates = {
      [paths.purchase(shopId, purchaseId)]: full,
      [`${paths.purchasesByBuyer(shopId, buyerUid)}/${purchaseId}`]: full,
      [paths.device(shopId, deviceId)]: device,
    };
    if (cost) {
      const priv = { purchasePrice: cost.purchasePrice, buyerUid, deviceId };
      updates[paths.purchasePrivate(shopId, purchaseId)] = priv;
      updates[paths.purchasePrivateByBuyer(shopId, buyerUid, purchaseId)] = priv;
    }
    await update(rootRef(), updates);
    return { purchaseId, deviceId, status: full.status };
  }

  // Owner review: approve flips the purchased device to 'available'
  // (enters stock count) atomically with the status change; reject marks
  // it 'rejected' (never counted). Idempotent: an already applied
  // purchase is never counted twice.
  async function reviewPurchase(shopId, ownerUid, purchaseId, approve) {
    if (ownerUid !== shopId) throw new Error('owner only');
    const purchase = await read(paths.purchase(shopId, purchaseId));
    if (!purchase) throw new Error('purchase not found');
    if (purchase.stockApplied) return { status: purchase.status, applied: false };
    const status = approve ? 'approved' : 'rejected';
    const updates = {
      [`${paths.purchase(shopId, purchaseId)}/status`]: status,
      [`${paths.purchase(shopId, purchaseId)}/reviewedBy`]: ownerUid,
      [`${paths.purchase(shopId, purchaseId)}/reviewedAt`]: serverTimestamp(),
      [`${paths.purchasesByBuyer(shopId, purchase.buyerUid)}/${purchaseId}/status`]: status,
      [`${paths.purchase(shopId, purchaseId)}/stockApplied`]: true,
      [`${paths.purchasesByBuyer(shopId, purchase.buyerUid)}/${purchaseId}/stockApplied`]: true,
    };
    if (purchase.deviceId) {
      updates[`${paths.device(shopId, purchase.deviceId)}/status`] =
        deviceStatusAfterReview(approve);
    }
    await update(rootRef(), updates);
    return { status, applied: true };
  }

  // Apply approved-but-not-applied purchases (auto-approval mode, or owner
  // opening the panel). Owner client runs this; rules keep stock writes
  // owner-only, so employees can never inflate stock directly.
  async function applyApprovedPurchases(shopId, ownerUid) {
    if (ownerUid !== shopId) throw new Error('owner only');
    const purchases = await read(paths.purchases(shopId)) || {};
    let applied = 0;
    for (const [id, p] of Object.entries(purchases)) {
      if (p?.status === 'approved' && !p.stockApplied) {
        await reviewPurchase(shopId, ownerUid, id, true);
        applied++;
      }
    }
    return applied;
  }

  return {
    signInWithGoogle, ensureTraderShop, joinShopAsSales,
    setMemberPermissions, recordPurchase, reviewPurchase, applyApprovedPurchases,
    setMemberActive, setMemberTarget, setPermissions, rotateJoinCode,
    saveProduct, recordSale, normalizeJoinCode,
  };
}
