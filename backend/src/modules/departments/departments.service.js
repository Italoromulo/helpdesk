import { createNamedEntityService } from '../../utils/namedEntity.js';

export const departmentsService = createNamedEntityService({
  model: 'department',
  entityType: 'Department',
  label: 'Department',
  codePrefix: 'DEPARTMENT',
});

export default departmentsService;
