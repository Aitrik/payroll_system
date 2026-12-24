/** Every backend path. Features never write URLs themselves. */
export const ENDPOINTS = {
  auth: {
    login: "/auth/login",
    register: "/auth/register",
    logout: "/auth/logout",
    me: "/auth/me",
    google: "/auth/google",
    mfaEnroll: "/auth/mfa/enroll",
    mfaVerify: "/auth/mfa/verify",
  },
  employees: { list: "/employees", detail: (id: string) => `/employees/${id}` },
  departments: { list: "/departments", detail: (id: string) => `/departments/${id}` },
  users: { list: "/users" },
  payroll: { runs: "/payroll/runs", run: (id: string) => `/payroll/runs/${id}` },
  salary: {
    components: "/salary-structure/components",
    component: (id: string) => `/salary-structure/components/${id}`,
    structures: "/salary-structure/structures",
    structure: (id: string) => `/salary-structure/structures/${id}`,
    assignments: "/salary-structure/assignments",
  },
} as const;
