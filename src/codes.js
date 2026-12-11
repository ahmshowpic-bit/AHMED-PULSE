export const COMPANIES = [{
  id: 'vodafone',
  name: 'فودافون'
}, {
  id: 'orange',
  name: 'أورانج'
}, {
  id: 'etisalat',
  name: 'اتصالات'
}, {
  id: 'we',
  name: 'وي'
}];
export const CODES = {
  'فودافون': [{
    label: 'معرفة رصيدك',
    code: '*868*1#'
  }, {
    label: 'شحن كارت',
    code: '*858*{card}#'
  }, {
    label: 'معرفة رقمك',
    code: '*878#'
  }],
  'أورانج': [{
    label: 'معرفة رصيدك',
    code: '#100#'
  }, {
    label: 'شحن كارت',
    code: '#102#'
  }, {
    label: 'أورنج كاش (القائمة)',
    code: '#7115#'
  }, {
    label: 'باقات الإنترنت',
    code: '#222#'
  }],
  'اتصالات': [{
    label: 'معرفة رصيدك',
    code: '*555#'
  }, {
    label: 'رصيد اتصالات كاش',
    code: '*777*4*{pin}#'
  }, {
    label: 'شحن كارت',
    code: '*556*{card}#'
  }, {
    label: 'تحويل رصيد',
    code: '*557*{number}*{amount}#'
  }, {
    label: 'معرفة رقمك',
    code: '*947#'
  }],
  'وي': [{
    label: 'معرفة رصيدك',
    code: '*550#'
  }, {
    label: 'شحن كارت',
    code: '*555*{card}#'
  }, {
    label: 'تحويل رصيد',
    code: '*551*{number}*{amount}#'
  }, {
    label: 'المتبقي من الباقة',
    code: '*414#'
  }, {
    label: 'معرفة رقمك',
    code: '*688#'
  }]
};
export const WALLETS = {
  'فودافون': {
    name: 'فودافون كاش',
    transfer: {
      code: '*9*7*{number}*{amount}#',
      clipboard: []
    },
    balance: {
      code: '*9*13#',
      clipboard: []
    }
  },
  'اتصالات': {
    name: 'اتصالات كاش',
    transfer: {
      code: '*777*1*{pin}*{amount}#',
      clipboard: ['number']
    },
    balance: {
      code: '*777*4*{pin}#',
      clipboard: []
    }
  }
};
export const TRANSFER_TEMPLATES = {
  'فودافون': '*9*7*{wallet}*',
  'أورانج': '',
  'اتصالات': '',
  'وي': ''
};
