
const Dashboard = () => {
  return (
    <div style={{ padding: 24, fontFamily: 'Arial, sans-serif' }}>
      <h1>Dashboard</h1>
      <p>Welcome to the payroll system dashboard.</p>
      <section style={{ marginTop: 16 }}>
        <h2>Overview</h2>
        <ul>
          <li>Employees: —</li>
          <li>Payrolls this month: —</li>
          <li>Pending approvals: —</li>
        </ul>
      </section>
    </div>
  );
};

export default Dashboard;
