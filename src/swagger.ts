const swaggerSpec = {
    openapi: '3.0.0',
    info: {
        title: 'Zoho Integration API',
        version: '0.1.0',
        description: 'API for Zoho OAuth integration, user auth, and organization management'
    },
    servers: [
        { url: 'http://localhost:3000', description: 'Local server' }
    ],
    paths: {
        '/api/auth/register': {
            post: {
                tags: [ 'Auth' ],
                summary: 'Register a new user',
                requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterRequest' } } } },
                responses: { '200': { description: 'User registered' } }
            }
        },
        '/api/auth/login': {
            post: {
                tags: [ 'Auth' ],
                summary: 'Login',
                requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } } },
                responses: { '200': { description: 'Logged in' } }
            }
        },
        '/api/auth/logout': { post: { tags: [ 'Auth' ], summary: 'Logout', responses: { '200': { description: 'Logged out' } } } },

        '/api/users/me': {
            get: { tags: [ 'Users' ], summary: 'Get current user', responses: { '200': { description: 'Current user' } } },
            put: { tags: [ 'Users' ], summary: 'Update current user', requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateUserRequest' } } } }, responses: { '200': { description: 'Updated' } } }
        },

        '/api/organizations': {
            post: { tags: [ 'Organizations' ], summary: 'Create organization', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateOrganizationRequest' } } } }, responses: { '200': { description: 'Created' } } },
            get: { tags: [ 'Organizations' ], summary: 'List organizations', responses: { '200': { description: 'List' } } }
        },

        '/api/organizations/{id}': {
            get: { tags: [ 'Organizations' ], summary: 'Get organization by id', parameters: [ { name: 'id', in: 'path', required: true, schema: { type: 'string' } } ], responses: { '200': { description: 'Organization' } } }
        },

        '/api/zoho/connect': {
            get: { tags: [ 'Zoho' ], summary: 'Start Zoho OAuth', parameters: [ { name: 'userId', in: 'query', schema: { type: 'string' } }, { name: 'organizationId', in: 'query', schema: { type: 'string' } } ], responses: { '302': { description: 'Redirect to Zoho' } } }
        },

        '/api/zoho/callback': {
            get: { tags: [ 'Zoho' ], summary: 'Zoho OAuth callback', parameters: [ { name: 'code', in: 'query', schema: { type: 'string' } }, { name: 'state', in: 'query', schema: { type: 'string' } } ], responses: { '302': { description: 'Redirect after connect' } } }
        },

        '/api/zoho/send-email': {
            post: {
                tags: [ 'Zoho' ],
                summary: 'Send email via Zoho Mail',
                requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SendEmailRequest' } } } },
                responses: { '200': { description: 'Message sent' }, '400': { description: 'Bad request' } }
            }
        }
    },
    components: {
        schemas: {
            RegisterRequest: {
                type: 'object',
                properties: { name: { type: 'string' }, email: { type: 'string' }, password: { type: 'string' }, organizationName: { type: 'string' } },
                required: [ 'email', 'password' ]
            },
            LoginRequest: { type: 'object', properties: { email: { type: 'string' }, password: { type: 'string' } }, required: [ 'email', 'password' ] },
            UpdateUserRequest: { type: 'object', properties: { name: { type: 'string' } } },
            CreateOrganizationRequest: { type: 'object', properties: { name: { type: 'string' } }, required: [ 'name' ] },
            SendEmailRequest: {
                type: 'object',
                properties: {
                    organizationId: { type: 'string' },
                    to: { type: 'string' },
                    subject: { type: 'string' },
                    body: { type: 'string' },
                    cc: { type: 'string' },
                    bcc: { type: 'string' }
                },
                required: [ 'organizationId', 'to', 'subject', 'body' ]
            }
        }
    }
};

export default swaggerSpec;
