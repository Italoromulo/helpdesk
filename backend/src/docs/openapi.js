const bearerAuth = [{ bearerAuth: [] }];

const errorResponse = (description) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ErrorResponse' },
    },
  },
});

const uuidPathParam = (name, description) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string', format: 'uuid' },
});

const paginationParams = [
  {
    name: 'page',
    in: 'query',
    schema: { type: 'integer', minimum: 1, default: 1 },
  },
  {
    name: 'limit',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 15 },
  },
];

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'SupportDesk API',
    version: '1.0.0',
    description:
      'REST API for SupportDesk IT helpdesk & ticket management system (Auth, Users, Departments, Categories, Tickets, Comments, Attachments, Admin Dashboard, and Audit Logs).',
  },
  servers: [
    {
      url: '/',
      description: 'Current API server',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health check' },
    { name: 'Auth', description: 'Authentication, JWT refresh cookies, and password recovery' },
    { name: 'Users', description: 'Admin user management and technician directory' },
    { name: 'Departments', description: 'Department management' },
    { name: 'Categories', description: 'Ticket category management' },
    { name: 'Tickets', description: 'Ticket lifecycle, assignment, claiming, and workflow' },
    { name: 'Comments', description: 'Ticket public replies and internal technician/admin notes' },
    { name: 'Attachments', description: 'Ticket file uploads and authorized downloads' },
    { name: 'Dashboard', description: 'Admin dashboard operational metrics' },
    { name: 'AuditLogs', description: 'Admin security and activity audit trail' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      refreshCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'refreshToken',
      },
    },
    schemas: {
      ErrorDetail: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          message: { type: 'string' },
          code: { type: 'string' },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: { nullable: true },
            },
            required: ['code', 'message'],
          },
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' },
        },
        required: ['page', 'limit', 'total', 'totalPages'],
      },
      Role: {
        type: 'string',
        enum: ['EMPLOYEE', 'TECHNICIAN', 'ADMIN'],
      },
      Priority: {
        type: 'string',
        enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      },
      TicketStatus: {
        type: 'string',
        enum: ['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED', 'CANCELLED'],
      },
      Department: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          active: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Category: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          active: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      UserSummary: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          role: { $ref: '#/components/schemas/Role' },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          role: { $ref: '#/components/schemas/Role' },
          departmentId: { type: 'string', format: 'uuid', nullable: true },
          active: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          department: {
            type: 'object',
            nullable: true,
            properties: {
              id: { type: 'string', format: 'uuid' },
              name: { type: 'string' },
            },
          },
        },
      },
      TicketComment: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          ticketId: { type: 'string', format: 'uuid' },
          authorId: { type: 'string', format: 'uuid' },
          content: { type: 'string' },
          isInternal: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          author: { $ref: '#/components/schemas/UserSummary' },
        },
      },
      TicketAttachment: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          ticketId: { type: 'string', format: 'uuid' },
          uploadedById: { type: 'string', format: 'uuid' },
          originalName: { type: 'string' },
          mimeType: { type: 'string' },
          sizeBytes: { type: 'integer' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      TicketHistory: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          ticketId: { type: 'string', format: 'uuid' },
          actorId: { type: 'string', format: 'uuid' },
          action: { type: 'string' },
          field: { type: 'string', nullable: true },
          oldValue: { type: 'string', nullable: true },
          newValue: { type: 'string', nullable: true },
          metadata: { nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          actor: { $ref: '#/components/schemas/UserSummary' },
        },
      },
      Ticket: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          protocol: { type: 'string', example: 'SD-2026-00001' },
          title: { type: 'string' },
          description: { type: 'string' },
          status: { $ref: '#/components/schemas/TicketStatus' },
          priority: { $ref: '#/components/schemas/Priority' },
          categoryId: { type: 'string', format: 'uuid' },
          requesterId: { type: 'string', format: 'uuid' },
          technicianId: { type: 'string', format: 'uuid', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          resolvedAt: { type: 'string', format: 'date-time', nullable: true },
          closedAt: { type: 'string', format: 'date-time', nullable: true },
          category: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              name: { type: 'string' },
            },
          },
          requester: { $ref: '#/components/schemas/UserSummary' },
          technician: {
            allOf: [{ $ref: '#/components/schemas/UserSummary' }],
            nullable: true,
          },
        },
      },
      DashboardSummary: {
        type: 'object',
        properties: {
          total: { type: 'integer' },
          open: { type: 'integer' },
          inProgress: { type: 'integer' },
          resolved: { type: 'integer' },
          avgResolutionHours: { type: 'number', format: 'double' },
          byPriority: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                priority: { $ref: '#/components/schemas/Priority' },
                count: { type: 'integer' },
              },
            },
          },
          byCategory: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                categoryId: { type: 'string', format: 'uuid' },
                categoryName: { type: 'string' },
                count: { type: 'integer' },
              },
            },
          },
          technicianPerformance: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                technicianId: { type: 'string', format: 'uuid' },
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                assignedCount: { type: 'integer' },
                resolvedCount: { type: 'integer' },
                avgResolutionHours: { type: 'number', format: 'double' },
              },
            },
          },
        },
      },
      AuditLog: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          actorId: { type: 'string', format: 'uuid', nullable: true },
          action: { type: 'string' },
          entityType: { type: 'string' },
          entityId: { type: 'string', nullable: true },
          ipAddress: { type: 'string', nullable: true },
          userAgent: { type: 'string', nullable: true },
          details: { nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          actor: {
            allOf: [{ $ref: '#/components/schemas/UserSummary' }],
            nullable: true,
          },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        responses: {
          200: {
            description: 'Service is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new employee account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 120 },
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8, maxLength: 128 },
                  departmentId: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Registered user created',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    user: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          400: errorResponse('Validation failed'),
          409: errorResponse('Email already registered'),
          429: errorResponse('Rate limited'),
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate and receive access token plus HttpOnly refresh cookie',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 1 },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Authenticated',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    accessToken: { type: 'string' },
                    user: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          400: errorResponse('Validation failed'),
          401: errorResponse('Invalid credentials'),
          403: errorResponse('Account inactive'),
          429: errorResponse('Rate limited'),
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token cookie and issue a new access token',
        security: [{ refreshCookie: [] }],
        responses: {
          200: {
            description: 'Token refreshed',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    accessToken: { type: 'string' },
                    user: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          401: errorResponse('Invalid or expired refresh token'),
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke refresh token and clear refresh cookie',
        security: [{ refreshCookie: [] }],
        responses: {
          200: {
            description: 'Logged out',
          },
        },
      },
    },
    '/api/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request a password reset email',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', format: 'email' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Reset request accepted' },
          400: errorResponse('Validation failed'),
          429: errorResponse('Rate limited'),
        },
      },
    },
    '/api/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password using a valid token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token', 'password'],
                properties: {
                  token: { type: 'string' },
                  password: { type: 'string', minLength: 8, maxLength: 128 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Password updated' },
          400: errorResponse('Invalid or expired reset token'),
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get the authenticated user profile',
        security: bearerAuth,
        responses: {
          200: {
            description: 'Current user',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    user: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
        },
      },
    },
    '/api/users': {
      get: {
        tags: ['Users'],
        summary: 'List users (ADMIN only)',
        security: bearerAuth,
        parameters: [
          { name: 'role', in: 'query', schema: { $ref: '#/components/schemas/Role' } },
          { name: 'active', in: 'query', schema: { type: 'boolean' } },
          { name: 'departmentId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          ...paginationParams,
        ],
        responses: {
          200: {
            description: 'Paginated user list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                    meta: { $ref: '#/components/schemas/PaginationMeta' },
                  },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        tags: ['Users'],
        summary: 'Create a user (ADMIN only)',
        security: bearerAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 120 },
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8, maxLength: 128 },
                  role: { $ref: '#/components/schemas/Role' },
                  departmentId: { type: 'string', format: 'uuid', nullable: true },
                  active: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'User created',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { user: { $ref: '#/components/schemas/User' } },
                },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Email already exists'),
        },
      },
    },
    '/api/users/technicians': {
      get: {
        tags: ['Users'],
        summary: 'List active technicians for ticket assignment (ADMIN only)',
        security: bearerAuth,
        responses: {
          200: {
            description: 'List of active technicians',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                  },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/users/{id}': {
      get: {
        tags: ['Users'],
        summary: 'Get user by ID (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'User ID')],
        responses: {
          200: {
            description: 'User found',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { user: { $ref: '#/components/schemas/User' } },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('User not found'),
        },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update user fields (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'User ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 120 },
                  email: { type: 'string', format: 'email' },
                  role: { $ref: '#/components/schemas/Role' },
                  departmentId: { type: 'string', format: 'uuid', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('User not found'),
          409: errorResponse('Email conflict'),
        },
      },
    },
    '/api/users/{id}/status': {
      patch: {
        tags: ['Users'],
        summary: 'Activate or deactivate a user (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'User ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['active'],
                properties: { active: { type: 'boolean' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'User status updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('User not found'),
        },
      },
    },
    '/api/departments': {
      get: {
        tags: ['Departments'],
        summary: 'List departments (public active list; includeInactive=true requires ADMIN)',
        parameters: [{ name: 'includeInactive', in: 'query', schema: { type: 'boolean' } }],
        responses: {
          200: {
            description: 'Department list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Department' } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Departments'],
        summary: 'Create a department (ADMIN only)',
        security: bearerAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 100 },
                  description: { type: 'string', maxLength: 500, nullable: true },
                  active: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Department created' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Department already exists'),
        },
      },
    },
    '/api/departments/{id}': {
      patch: {
        tags: ['Departments'],
        summary: 'Update a department (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Department ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 100 },
                  description: { type: 'string', maxLength: 500, nullable: true },
                  active: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Department updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Department not found'),
          409: errorResponse('Department name already exists'),
        },
      },
    },
    '/api/categories': {
      get: {
        tags: ['Categories'],
        summary: 'List categories (authenticated; includeInactive=true requires ADMIN)',
        security: bearerAuth,
        parameters: [{ name: 'includeInactive', in: 'query', schema: { type: 'boolean' } }],
        responses: {
          200: {
            description: 'Category list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Category' } },
                  },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
        },
      },
      post: {
        tags: ['Categories'],
        summary: 'Create a category (ADMIN only)',
        security: bearerAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 100 },
                  description: { type: 'string', maxLength: 500, nullable: true },
                  active: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Category created' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Category already exists'),
        },
      },
    },
    '/api/categories/{id}': {
      patch: {
        tags: ['Categories'],
        summary: 'Update a category (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Category ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 100 },
                  description: { type: 'string', maxLength: 500, nullable: true },
                  active: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Category updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Category not found'),
          409: errorResponse('Category name already exists'),
        },
      },
    },
    '/api/tickets': {
      get: {
        tags: ['Tickets'],
        summary: 'List tickets scoped by user role with filters, sorting, and pagination',
        security: bearerAuth,
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { $ref: '#/components/schemas/TicketStatus' } },
          { name: 'priority', in: 'query', schema: { $ref: '#/components/schemas/Priority' } },
          { name: 'categoryId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'technicianId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'unassigned', in: 'query', schema: { type: 'boolean' } },
          {
            name: 'sortBy',
            in: 'query',
            schema: { type: 'string', enum: ['createdAt', 'updatedAt', 'priority'], default: 'createdAt' },
          },
          {
            name: 'sortOrder',
            in: 'query',
            schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          },
          ...paginationParams,
        ],
        responses: {
          200: {
            description: 'Paginated tickets list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Ticket' } },
                    meta: { $ref: '#/components/schemas/PaginationMeta' },
                  },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
        },
      },
      post: {
        tags: ['Tickets'],
        summary: 'Create a new support ticket',
        security: bearerAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title', 'description', 'categoryId'],
                properties: {
                  title: { type: 'string', minLength: 3, maxLength: 200 },
                  description: { type: 'string', minLength: 1, maxLength: 10000 },
                  categoryId: { type: 'string', format: 'uuid' },
                  priority: { $ref: '#/components/schemas/Priority' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Ticket created',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { ticket: { $ref: '#/components/schemas/Ticket' } },
                },
              },
            },
          },
          400: errorResponse('Validation error or inactive category'),
          401: errorResponse('Unauthorized'),
        },
      },
    },
    '/api/tickets/{id}': {
      get: {
        tags: ['Tickets'],
        summary: 'Get ticket details with comments, attachments, and history',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        responses: {
          200: {
            description: 'Ticket detail',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { ticket: { $ref: '#/components/schemas/Ticket' } },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Ticket not found'),
        },
      },
    },
    '/api/tickets/{id}/status': {
      patch: {
        tags: ['Tickets'],
        summary: 'Transition ticket status',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: { status: { $ref: '#/components/schemas/TicketStatus' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Status updated' },
          400: errorResponse('Invalid status transition'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Ticket not found'),
        },
      },
    },
    '/api/tickets/{id}/priority': {
      patch: {
        tags: ['Tickets'],
        summary: 'Update ticket priority',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['priority'],
                properties: { priority: { $ref: '#/components/schemas/Priority' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Priority updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Ticket not found'),
        },
      },
    },
    '/api/tickets/{id}/assign': {
      patch: {
        tags: ['Tickets'],
        summary: 'Assign or unassign a technician (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['technicianId'],
                properties: {
                  technicianId: { type: 'string', format: 'uuid', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Ticket assignment updated' },
          400: errorResponse('Invalid technician or state'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Ticket not found'),
        },
      },
    },
    '/api/tickets/{id}/claim': {
      post: {
        tags: ['Tickets'],
        summary: 'Claim an open unassigned ticket (TECHNICIAN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        responses: {
          200: { description: 'Ticket claimed' },
          400: errorResponse('Ticket cannot be claimed'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Ticket not found'),
          409: errorResponse('Ticket already assigned'),
        },
      },
    },
    '/api/tickets/{id}/comments': {
      post: {
        tags: ['Comments'],
        summary: 'Add a public comment or internal note to a ticket',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: {
                  content: { type: 'string', minLength: 1, maxLength: 5000 },
                  isInternal: { type: 'boolean', default: false },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Comment created',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { comment: { $ref: '#/components/schemas/TicketComment' } },
                },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Ticket not found'),
        },
      },
    },
    '/api/tickets/{id}/attachments': {
      post: {
        tags: ['Attachments'],
        summary: 'Upload up to 5 attachments (max 5MB each) to a ticket',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['files'],
                properties: {
                  files: {
                    type: 'array',
                    items: { type: 'string', format: 'binary' },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Attachments uploaded',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    attachments: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/TicketAttachment' },
                    },
                  },
                },
              },
            },
          },
          400: errorResponse('Invalid file type, signature, or size'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Ticket not found'),
        },
      },
    },
    '/api/attachments/{attachmentId}/download': {
      get: {
        tags: ['Attachments'],
        summary: 'Download an authorized ticket attachment',
        security: bearerAuth,
        parameters: [uuidPathParam('attachmentId', 'Attachment ID')],
        responses: {
          200: {
            description: 'Binary file stream',
            content: {
              'application/octet-stream': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Attachment not found'),
        },
      },
    },
    '/api/dashboard/summary': {
      get: {
        tags: ['Dashboard'],
        summary: 'Get admin dashboard operational summary (ADMIN only)',
        security: bearerAuth,
        responses: {
          200: {
            description: 'Dashboard metrics summary',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DashboardSummary' },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/audit-logs': {
      get: {
        tags: ['AuditLogs'],
        summary: 'Query paginated audit logs (ADMIN only)',
        security: bearerAuth,
        parameters: [
          { name: 'action', in: 'query', schema: { type: 'string' } },
          { name: 'entityType', in: 'query', schema: { type: 'string' } },
          { name: 'actorId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          ...paginationParams,
        ],
        responses: {
          200: {
            description: 'Paginated audit logs',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/AuditLog' } },
                    meta: { $ref: '#/components/schemas/PaginationMeta' },
                  },
                },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/quick-replies': {
      get: {
        tags: ['QuickReplies'],
        summary: 'List quick reply templates (TECHNICIAN and ADMIN)',
        security: bearerAuth,
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'categoryId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'isInternal', in: 'query', schema: { type: 'boolean' } },
          { name: 'includeInactive', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: {
          200: { description: 'Quick reply list' },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        tags: ['QuickReplies'],
        summary: 'Create quick reply template (ADMIN only)',
        security: bearerAuth,
        responses: {
          201: { description: 'Quick reply created' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/quick-replies/{id}': {
      patch: {
        tags: ['QuickReplies'],
        summary: 'Update quick reply template (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Quick Reply ID')],
        responses: {
          200: { description: 'Quick reply updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Not found'),
        },
      },
    },
    '/api/quick-replies/{id}/status': {
      patch: {
        tags: ['QuickReplies'],
        summary: 'Activate or deactivate quick reply template (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Quick Reply ID')],
        responses: {
          200: { description: 'Quick reply status updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Not found'),
        },
      },
    },
    '/api/sla/policies': {
      get: {
        tags: ['SLA'],
        summary: 'Get SLA policies, business calendar, and holidays (ADMIN only)',
        security: bearerAuth,
        responses: {
          200: { description: 'SLA configuration' },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/sla/policies/{priority}': {
      put: {
        tags: ['SLA'],
        summary: 'Update SLA policy for a priority (ADMIN only)',
        security: bearerAuth,
        parameters: [
          {
            name: 'priority',
            in: 'path',
            required: true,
            schema: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
          },
        ],
        responses: {
          200: { description: 'Policy updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/sla/calendar': {
      put: {
        tags: ['SLA'],
        summary: 'Update business hours calendar (ADMIN only)',
        security: bearerAuth,
        responses: {
          200: { description: 'Calendar updated' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/sla/holidays': {
      post: {
        tags: ['SLA'],
        summary: 'Create business holiday (ADMIN only)',
        security: bearerAuth,
        responses: {
          201: { description: 'Holiday created' },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Holiday already exists'),
        },
      },
    },
    '/api/sla/holidays/{id}': {
      delete: {
        tags: ['SLA'],
        summary: 'Delete business holiday (ADMIN only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Holiday ID')],
        responses: {
          200: { description: 'Holiday deleted' },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Not found'),
        },
      },
    },
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List current user notifications',
        security: bearerAuth,
        parameters: [
          { name: 'unreadOnly', in: 'query', schema: { type: 'boolean' } },
          ...paginationParams,
        ],
        responses: {
          200: { description: 'Paginated notifications with unreadCount' },
          401: errorResponse('Unauthorized'),
        },
      },
    },
    '/api/notifications/unread-count': {
      get: {
        tags: ['Notifications'],
        summary: 'Get unread notifications count',
        security: bearerAuth,
        responses: {
          200: { description: 'Unread count' },
          401: errorResponse('Unauthorized'),
        },
      },
    },
    '/api/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark notification as read',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Notification ID')],
        responses: {
          200: { description: 'Marked as read' },
          403: errorResponse('Forbidden'),
          404: errorResponse('Not found'),
        },
      },
    },
    '/api/notifications/read-all': {
      post: {
        tags: ['Notifications'],
        summary: 'Mark all notifications as read',
        security: bearerAuth,
        responses: {
          200: { description: 'All marked as read' },
          401: errorResponse('Unauthorized'),
        },
      },
    },
    '/api/notifications/preferences': {
      get: {
        tags: ['Notifications'],
        summary: 'Get notification preferences',
        security: bearerAuth,
        responses: { 200: { description: 'User preferences' } },
      },
      put: {
        tags: ['Notifications'],
        summary: 'Update notification preferences',
        security: bearerAuth,
        responses: { 200: { description: 'Updated preferences' } },
      },
    },
    '/api/tickets/{id}/rating': {
      post: {
        tags: ['Ratings'],
        summary: 'Submit CSAT rating (1-5) for a resolved/closed ticket (requester only)',
        security: bearerAuth,
        parameters: [uuidPathParam('id', 'Ticket ID')],
        responses: {
          201: { description: 'Rating created' },
          400: errorResponse('Ticket not resolved or validation error'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Rating already exists for this cycle'),
        },
      },
    },
    '/api/ratings': {
      get: {
        tags: ['Ratings'],
        summary: 'List CSAT ratings with filters (ADMIN only)',
        security: bearerAuth,
        parameters: [
          { name: 'technicianId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'categoryId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'maxScore', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } },
          { name: 'startDate', in: 'query', schema: { type: 'string' } },
          { name: 'endDate', in: 'query', schema: { type: 'string' } },
          ...paginationParams,
        ],
        responses: {
          200: { description: 'Paginated CSAT ratings' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/reports': {
      get: {
        tags: ['Reports'],
        summary: 'Generate filtered analytical report (ADMIN only)',
        security: bearerAuth,
        parameters: [
          { name: 'startDate', in: 'query', schema: { type: 'string' } },
          { name: 'endDate', in: 'query', schema: { type: 'string' } },
          { name: 'technicianId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'departmentId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'categoryId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'priority', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'slaStatus', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Report summary, breakdowns, timeline, and tickets' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/reports/export': {
      get: {
        tags: ['Reports'],
        summary: 'Export filtered report as CSV or XLSX (ADMIN only)',
        security: bearerAuth,
        parameters: [
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['csv', 'xlsx'] } },
        ],
        responses: {
          200: { description: 'File download stream' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/kb/articles': {
      get: {
        tags: ['Knowledge Base'],
        summary: 'List knowledge base articles (RBAC-filtered)',
        security: bearerAuth,
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'categoryId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] } },
          { name: 'visibility', in: 'query', schema: { type: 'string', enum: ['PUBLIC', 'INTERNAL'] } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          200: { description: 'Paginated knowledge articles' },
        },
      },
      post: {
        tags: ['Knowledge Base'],
        summary: 'Create knowledge article (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        responses: {
          201: { description: 'Article created' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/kb/articles/{id}': {
      get: {
        tags: ['Knowledge Base'],
        summary: 'Get knowledge article detail and increment view count',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Knowledge article' },
          404: errorResponse('Not found'),
        },
      },
      patch: {
        tags: ['Knowledge Base'],
        summary: 'Update knowledge article (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Article updated' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/kb/articles/{id}/status': {
      patch: {
        tags: ['Knowledge Base'],
        summary: 'Set article status (DRAFT, PUBLISHED, ARCHIVED)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Status updated' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/tickets/{id}/articles': {
      post: {
        tags: ['Knowledge Base'],
        summary: 'Link a knowledge article to a ticket (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          201: { description: 'Article linked' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/tickets/{id}/articles/{articleId}': {
      delete: {
        tags: ['Knowledge Base'],
        summary: 'Unlink a knowledge article from a ticket (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'articleId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          200: { description: 'Article unlinked' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/assets': {
      get: {
        tags: ['Assets'],
        summary: 'List IT assets (EMPLOYEE sees only assigned assets)',
        security: bearerAuth,
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'type', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'departmentId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          200: { description: 'Paginated assets' },
        },
      },
      post: {
        tags: ['Assets'],
        summary: 'Register a new IT asset (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        responses: {
          201: { description: 'Asset created' },
          403: errorResponse('Forbidden'),
          409: errorResponse('Duplicate assetTag or serialNumber'),
        },
      },
    },
    '/api/assets/{id}': {
      get: {
        tags: ['Assets'],
        summary: 'Get asset details, movement history, and linked tickets',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Asset details' },
          403: errorResponse('Forbidden'),
          404: errorResponse('Not found'),
        },
      },
      patch: {
        tags: ['Assets'],
        summary: 'Update asset and log automatic movement history (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Asset updated' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/tickets/{id}/relations': {
      post: {
        tags: ['Tickets'],
        summary: 'Link a related or duplicate ticket (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          201: { description: 'Relation created' },
          400: errorResponse('Self-relation not allowed'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Relation already exists'),
        },
      },
    },
    '/api/tickets/{id}/relations/{relationId}': {
      delete: {
        tags: ['Tickets'],
        summary: 'Remove a ticket relation (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'relationId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          200: { description: 'Relation removed' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/automations': {
      get: {
        tags: ['Automations'],
        summary: 'List automation rules (ADMIN only)',
        security: bearerAuth,
        responses: {
          200: { description: 'Automation rules list' },
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        tags: ['Automations'],
        summary: 'Create automation rule (ADMIN only)',
        security: bearerAuth,
        responses: {
          201: { description: 'Rule created' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/automations/{id}': {
      patch: {
        tags: ['Automations'],
        summary: 'Update or toggle automation rule (ADMIN only)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Rule updated' },
          403: errorResponse('Forbidden'),
        },
      },
      delete: {
        tags: ['Automations'],
        summary: 'Delete automation rule (ADMIN only)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Rule deleted' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/automations/executions': {
      get: {
        tags: ['Automations'],
        summary: 'List recent automation execution logs (ADMIN only)',
        security: bearerAuth,
        responses: {
          200: { description: 'Execution logs' },
        },
      },
    },
    '/api/automations/run-sla-check': {
      post: {
        tags: ['Automations'],
        summary: 'Run SLA automation sweep on open tickets (ADMIN only)',
        security: bearerAuth,
        responses: {
          200: { description: 'Sweep summary' },
        },
      },
    },
    '/api/tickets/{id}/approval': {
      post: {
        tags: ['Tickets'],
        summary: 'Approve or reject a ticket requiring administrative approval (ADMIN only)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Approval decision recorded' },
          400: errorResponse('Ticket not pending approval'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/tickets/{id}/merge': {
      post: {
        tags: ['Tickets'],
        summary: 'Merge duplicate ticket into target ticket and cancel source (TECHNICIAN or ADMIN)',
        security: bearerAuth,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Ticket merged' },
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/api/search': {
      get: {
        tags: ['Search'],
        summary: 'Global RBAC-scoped search across tickets, KB articles, and assets',
        security: bearerAuth,
        parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }],
        responses: {
          200: { description: 'Grouped search results' },
        },
      },
    },
    '/api/events/stream': {
      get: {
        tags: ['Realtime'],
        summary: 'Server-Sent Events stream for real-time notifications and ticket updates',
        security: bearerAuth,
        responses: {
          200: { description: 'text/event-stream' },
        },
      },
    },
    '/api/auth/2fa/setup': {
      post: {
        tags: ['Auth'],
        summary: 'Generate TOTP secret and otpauth URI for 2FA enrollment',
        security: bearerAuth,
        responses: { 200: { description: 'Secret and otpauthUrl' } },
      },
    },
    '/api/auth/2fa/verify': {
      post: {
        tags: ['Auth'],
        summary: 'Verify TOTP code and enable 2FA',
        security: bearerAuth,
        responses: { 200: { description: '2FA enabled' } },
      },
    },
    '/api/auth/login/2fa': {
      post: {
        tags: ['Auth'],
        summary: 'Complete login with MFA token and 6-digit TOTP code',
        responses: { 200: { description: 'Access token and user' } },
      },
    },
    '/api/services': {
      get: { tags: ['Status Page'], summary: 'List service health components', security: bearerAuth, responses: { 200: { description: 'Service components' } } },
      post: { tags: ['Status Page'], summary: 'Create service component (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 201: { description: 'Created' } } },
    },
    '/api/problems': {
      get: { tags: ['Problems'], summary: 'List ITIL problem records (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 200: { description: 'Problems list' } } },
      post: { tags: ['Problems'], summary: 'Create ITIL problem record (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 201: { description: 'Created' } } },
    },
    '/api/webhooks': {
      get: { tags: ['Webhooks'], summary: 'List outbound webhooks (ADMIN)', security: bearerAuth, responses: { 200: { description: 'Webhooks list' } } },
      post: { tags: ['Webhooks'], summary: 'Create outbound webhook (ADMIN)', security: bearerAuth, responses: { 201: { description: 'Created' } } },
    },
    '/api/integrations/inbound-email': {
      post: { tags: ['Integrations'], summary: 'Convert inbound email payload into ticket or comment (ADMIN)', security: bearerAuth, responses: { 201: { description: 'Ticket created' } } },
    },
    '/api/licenses': {
      get: { tags: ['Assets'], summary: 'List software licenses (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 200: { description: 'Licenses list' } } },
      post: { tags: ['Assets'], summary: 'Create software license (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 201: { description: 'Created' } } },
    },
    '/api/tickets/{id}/tasks': {
      post: { tags: ['Tickets'], summary: 'Add checklist task to ticket (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 201: { description: 'Task created' } } },
    },
    '/api/changes': {
      get: { tags: ['Changes'], summary: 'List ITIL change requests (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 200: { description: 'Changes list' } } },
      post: { tags: ['Changes'], summary: 'Schedule ITIL change request (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 201: { description: 'Change created' } } },
    },
    '/api/assets/{id}/accept-custody': {
      post: { tags: ['Assets'], summary: 'Accept digital custody term for assigned asset', security: bearerAuth, responses: { 200: { description: 'Custody accepted' } } },
    },
    '/api/users/me/availability': {
      patch: { tags: ['Users'], summary: 'Update own on-call shift and out-of-office availability (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 200: { description: 'Updated' } } },
    },
    '/api/webhooks/deliveries': {
      get: { tags: ['Webhooks'], summary: 'List webhook delivery logs (ADMIN)', security: bearerAuth, responses: { 200: { description: 'Delivery logs' } } },
    },
    '/api/assets/{id}/custody-pdf': {
      get: { tags: ['Assets'], summary: 'Download PDF custody term for assigned asset', security: bearerAuth, responses: { 200: { description: 'PDF binary' } } },
    },
    '/api/assets/import': {
      post: { tags: ['Assets'], summary: 'Bulk import assets from CSV (ADMIN)', security: bearerAuth, responses: { 200: { description: 'Import result' } } },
    },
    '/api/users/import': {
      post: { tags: ['Users'], summary: 'Bulk import users from CSV (ADMIN)', security: bearerAuth, responses: { 200: { description: 'Import result' } } },
    },
    '/api/dashboard/wallboard': {
      get: { tags: ['Dashboard'], summary: 'Real-time queue wallboard metrics (TECHNICIAN/ADMIN)', security: bearerAuth, responses: { 200: { description: 'Wallboard data' } } },
    },
  },
};

export default openApiSpec;
