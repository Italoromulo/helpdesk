import { createNamedEntityService } from '../../utils/namedEntity.js';

export const categoriesService = createNamedEntityService({
  model: 'category',
  entityType: 'Category',
  label: 'Category',
  codePrefix: 'CATEGORY',
});

export default categoriesService;
