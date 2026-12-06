import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// A CLI (migrate) usa a conexão direta; a API usa a pooled (DATABASE_URL).
// `?? ''` em vez de env(): `prisma generate` precisa rodar sem banco configurado.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DIRECT_URL ?? '' },
});
