const fs = require('fs');
const path = require('path');

// Prisma bakes the datasource provider into the generated client. Local
// development uses SQLite; Cloud Run uses Postgres. This script produces the
// Postgres variant from the single source schema so the two cannot drift.
const source = path.join(__dirname, '..', 'prisma', 'schema.prisma');
const target = path.join(__dirname, '..', 'prisma', 'schema.postgres.prisma');

let schema = fs.readFileSync(source, 'utf8');
if (!/provider\s*=\s*"sqlite"/.test(schema)) {
  throw new Error('schema.prisma no longer uses the sqlite provider.');
}
schema = schema.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
fs.writeFileSync(target, schema);
console.log(`Wrote ${target}`);
