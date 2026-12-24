-- Gives the starter salary structures to companies that have set up nothing of their own.
-- New companies get the same ones when they are created: src/salary-structure/starter-salaries.ts
WITH empty AS (
  SELECT c.id FROM companies c
  WHERE NOT EXISTS (SELECT 1 FROM salary_components x WHERE x.company_id = c.id)
    AND NOT EXISTS (SELECT 1 FROM salary_structures x WHERE x.company_id = c.id)
), added_components AS (
  INSERT INTO salary_components (company_id, code, name, type, calculation_type, default_value, display_order, updated_at)
  SELECT empty.id, v.code, v.name, v.type::"SalaryComponentType", v.calc::"SalaryCalculationType", v.value, v.pos, now()
  FROM empty CROSS JOIN (VALUES
    ('BASIC', 'Basic', 'earning', 'pct_of_ctc', 50, 1),
    ('HRA', 'HRA', 'earning', 'pct_of_basic', 40, 2),
    ('CONV', 'Conveyance', 'earning', 'flat', 1600, 3),
    ('SPL', 'Special Allowance', 'earning', 'residual', 0, 4),
    ('PF', 'Provident Fund', 'deduction', 'statutory_pf', 0, 5),
    ('BASICFIX', 'Basic (fixed)', 'earning', 'flat', 20000, 6)
  ) AS v (code, name, type, calc, value, pos)
  RETURNING id, company_id, code
), added_structures AS (
  INSERT INTO salary_structures (company_id, name, updated_at)
  SELECT empty.id, v.name, now()
  FROM empty CROSS JOIN (VALUES ('With PF'), ('No PF'), ('Fixed Basic with PF')) AS v (name)
  RETURNING id, company_id, name
)
INSERT INTO salary_structure_components (company_id, salary_structure_id, salary_component_id, display_order)
SELECT s.company_id, s.id, c.id, v.pos
FROM (VALUES
  ('With PF', 'BASIC', 1), ('With PF', 'HRA', 2), ('With PF', 'CONV', 3), ('With PF', 'SPL', 4), ('With PF', 'PF', 5),
  ('No PF', 'BASIC', 1), ('No PF', 'HRA', 2), ('No PF', 'CONV', 3), ('No PF', 'SPL', 4),
  ('Fixed Basic with PF', 'BASICFIX', 1), ('Fixed Basic with PF', 'SPL', 2), ('Fixed Basic with PF', 'PF', 3)
) AS v (structure, code, pos)
JOIN added_structures s ON s.name = v.structure
JOIN added_components c ON c.company_id = s.company_id AND c.code = v.code;
