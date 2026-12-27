import React from 'react';
import EmployeeApp from './trader/EmployeeApp.jsx';
import UpdateGate from './components/UpdateGate';

// التطبيق اتحوّل من داخله: نفس الحزمة ونفس المحدّث الداخلي،
// والواجهة بقت واجهة موظف نظام التجار «سعّرها».
export default function App() {
  return <>
    <EmployeeApp />
    <UpdateGate />
  </>;
}
