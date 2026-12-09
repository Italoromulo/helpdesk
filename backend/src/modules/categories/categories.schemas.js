import { createNamedEntitySchemas } from '../../utils/namedEntity.js';

const {
  listSchema: listCategoriesSchema,
  createSchema: createCategorySchema,
  updateSchema: updateCategorySchema,
} = createNamedEntitySchemas('category');

export { listCategoriesSchema, createCategorySchema, updateCategorySchema };
