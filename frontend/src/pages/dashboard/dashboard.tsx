import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowUpRight, BarChart2, Clock5, DollarSign, ShieldCheck, Users } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";

const stats = [
  {
    title: "Total Employees",
    value: "457",
    icon: <Users className="h-5 w-5" />,
    description: "90% of employees are regular staff.",
    cardBg: "#e8f5f0",
    iconBg: "#2dbe8a",
  },
  {
    title: "Payroll Processed",
    value: "$45,457",
    icon: <DollarSign className="h-5 w-5" />,
    description: "90% payroll completed for this month.",
    cardBg: "#fff8ec",
    iconBg: "#f59e0b",
  },
  {
    title: "Pending Pay",
    value: "$74,897",
    icon: <Clock5 className="h-5 w-5" />,
    description: "90% of payroll is still pending approval.",
    cardBg: "#fff3e8",
    iconBg: "#f97316",
  },
  {
    title: "Tax & Deduction",
    value: "$87,478",
    icon: <ShieldCheck className="h-5 w-5" />,
    description: "90% of employees have completed tax deductions.",
    cardBg: "#fdecea",
    iconBg: "#ef4444",
  },
];

const chartData = [
  { month: "Jan", amount: 24000 },
  { month: "Feb", amount: 28000 },
  { month: "Mar", amount: 32000 },
  { month: "Apr", amount: 38000 },
  { month: "May", amount: 45000 },
  { month: "Jun", amount: 41000 },
  { month: "Jul", amount: 47000 },
];

const attendance = [
  { name: "Kandi M. Zielinski", checkIn: "09:00", checkOut: "10:00", status: "Late" },
  { name: "Guillermina R. Riley", checkIn: "09:00", checkOut: "10:00", status: "Late" },
  { name: "Pauline C. Chestnut", checkIn: "09:00", checkOut: "10:00", status: "Absence" },
  { name: "Maria J. Beard", checkIn: "09:00", checkOut: "10:00", status: "On time" },
];

const payrollActivities = [
  { name: "Kandi M. Zielinski", role: "UI/UX Designer", amount: "$250.00", status: "Paid" },
  { name: "Guillermina R. Riley", role: "Web Developer", amount: "$250.00", status: "Pending" },
  { name: "Pauline C. Chestnut", role: "Graphic Designer", amount: "$250.00", status: "Paid" },
];

const statusClasses: Record<string, string> = {
  Paid: "bg-emerald-100 text-emerald-800",
  Pending: "bg-amber-100 text-amber-900",
  Absence: "bg-red-100 text-red-800",
  "On time": "bg-emerald-100 text-emerald-800",
  Late: "bg-amber-100 text-amber-900",
};

const Dashboard = () => {
  return (
    <div className="space-y-4">

      {/* Page Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <BarChart2 className="h-5 w-5 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Dashboard Overview</h1>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((item) => (
          <div
            key={item.title}
            className="relative flex flex-col gap-2 rounded-2xl p-5 shadow-sm"
            style={{ backgroundColor: item.cardBg }}
          >
            {/* Icon circle — top right */}
            <div
              className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full text-white shrink-0"
              style={{ backgroundColor: item.iconBg }}
            >
              {item.icon}
            </div>

            {/* Title */}
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500 pr-12">
              {item.title}
            </p>

            {/* Value */}
            <p className="text-2xl font-bold text-gray-900">{item.value}</p>

          </div>
        ))}
      </div>

      {/* Middle Row: Chart (left) + Attendance (right) */}
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">

        {/* Payroll Expenses Chart */}
        <Card className="shadow-sm">
          <CardHeader className="px-6 pt-6 pb-2 flex flex-row items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="text-xl font-bold">Payroll Expenses Breakdown</CardTitle>
              <CardDescription>Here's a graph of payroll expenses breakdown</CardDescription>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 shrink-0">
              <ArrowUpRight className="h-3.5 w-3.5" /> 13% this month
            </span>
          </CardHeader>
          <CardContent className="px-6 pb-6">
            <div className="h-[280px] mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 16, right: 8, left: -20, bottom: 0 }}
                  barSize={32}
                >
                  <CartesianGrid vertical={false} stroke="var(--border)" opacity={0.4} />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontWeight: 600 }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(99,102,241,0.06)" }}
                    contentStyle={{
                      background: "var(--card)",
                      border: "1px solid var(--border)",
                      borderRadius: 12,
                      boxShadow: "0 4px 20px rgba(15,23,42,0.08)",
                    }}
                    labelStyle={{ fontWeight: 700, color: "var(--foreground)" }}
                    itemStyle={{ color: "var(--foreground)" }}
                    formatter={(value: number) => [`$${value.toLocaleString()}`, "Amount"]}
                  />
                  <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
                    {chartData.map((_entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          index === 4
                            ? "var(--primary)"
                            : "color-mix(in oklch, var(--primary) 30%, transparent)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Attendance */}
        <Card className="shadow-sm">
          <CardHeader className="px-6 pt-6 pb-2 flex flex-row items-start justify-between">
            <div className="space-y-1">
              <CardTitle className="text-xl font-bold">Attendance</CardTitle>
              <CardDescription>Live attendance status for your top employees.</CardDescription>
            </div>
            <button className="text-xs font-semibold text-primary border border-primary rounded-full px-3 py-1 hover:bg-primary/5 transition-colors shrink-0">
              See more
            </button>
          </CardHeader>
          <CardContent className="px-6 pb-6">
            <table className="w-full text-sm mt-2">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Attendance</th>
                  <th className="text-left py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Check in &amp; out</th>
                  <th className="text-right py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {attendance.map((user) => (
                  <tr key={user.name}>
                    <td className="py-3 font-medium text-foreground text-xs">{user.name}</td>
                    <td className="py-3 text-muted-foreground text-xs">{user.checkIn} &nbsp; {user.checkOut}</td>
                    <td className="py-3 text-right">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClasses[user.status] ?? "bg-slate-100 text-slate-800"}`}>
                        {user.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Full-width Payroll Activities */}
      <Card className="shadow-sm">
        <CardHeader className="px-6 pt-6 pb-2 flex flex-row items-start justify-between">
          <div className="space-y-1">
            <CardTitle className="text-xl font-bold">Payroll Activities</CardTitle>
            <CardDescription>Here are employee payroll information for this month</CardDescription>
          </div>
          <button className="text-xs font-semibold text-primary border border-primary rounded-full px-3 py-1 hover:bg-primary/5 transition-colors shrink-0">
            See more
          </button>
        </CardHeader>
        <CardContent className="px-6 pb-6 overflow-x-auto">
          <table className="w-full text-sm mt-2">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Employee name</th>
                <th className="text-left py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Position</th>
                <th className="text-left py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Salary paid</th>
                <th className="text-right py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payrollActivities.map((item) => (
                <tr key={item.name} className="hover:bg-muted/40 transition-colors">
                  <td className="py-4 font-semibold text-foreground">{item.name}</td>
                  <td className="py-4 text-muted-foreground uppercase text-xs font-semibold tracking-wide">{item.role}</td>
                  <td className="py-4 text-foreground font-medium">{item.amount}</td>
                  <td className="py-4 text-right">
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClasses[item.status] ?? "bg-slate-100 text-slate-800"}`}>
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

    </div>
  );
};

export default Dashboard;