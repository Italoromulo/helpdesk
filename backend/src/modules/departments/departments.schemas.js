import { createNamedEntitySchemas } from '../../utils/namedEntity.js';

const {
  listSchema: listDepartmentsSchema,
  createSchema: createDepartmentSchema,
  updateSchema: updateDepartmentSchema,
} = createNamedEntitySchemas('department');

export { listDepartmentsSchema, createDepartmentSchema, updateDepartmentSchema };
