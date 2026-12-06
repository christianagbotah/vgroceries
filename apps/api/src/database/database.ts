import {
  Global,
  Inject,
  Injectable,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { API_CONFIG, ApiConfig } from "../config";
import { assertInstallationDatabase, type InstallationDatabaseEvidence } from "../installation-binding";
import { assertUtcDeadlineClock, type DatabaseClockEvidence } from "./utc-deadline-guard";

@Injectable()
export class Database
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    super({
      adapter: new PrismaPg({
        connectionString: config.databaseUrl,
        // SECURITY: PrismaPg's DateTime -> timestamptz bindings can shift
        // expiration deadlines by the PostgreSQL session's timezone offset.
        // Pin every pooled connection to UTC irrespective of DB host defaults.
        // Verified under both UTC and America/Toronto Node runtimes:
        // an expiry 60s in the past remains 60s in the past in SQL.
        options: "-c timezone=UTC",
        max: 10,
        connectionTimeoutMillis: 5000,
        idleTimeoutMillis: 30000,
      }),
    });
  }
  async onModuleInit() {
    await this.$connect();
    try {
      // Check the actual PrismaPg connection, not the PostgreSQL server's
      // global default. The adapter's `options: -c timezone=UTC` applies to
      // every pooled connection. A drifted session or clock must halt startup.
      const rows = await this.$queryRaw<DatabaseClockEvidence[]>`
        SELECT current_setting('TimeZone') AS timezone,
               EXTRACT(EPOCH FROM clock_timestamp())::float8 AS epoch_seconds
      `;
      assertUtcDeadlineClock(rows);
      if(this.config.installationBinding){
        const evidence=await this.$queryRaw<InstallationDatabaseEvidence[]>`
          SELECT current_database()::text AS database,current_user::text AS role,
                 session_user::text AS "sessionRole",
                 (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls OR r.rolreplication
                   OR pg_has_role(current_user,(SELECT datdba FROM pg_database WHERE datname=current_database()),'MEMBER')) AS privileged,
                 b."tenantId",b.slug,b.hostname
          FROM pg_roles r LEFT JOIN "InstallationIdentity" b ON b.id='main'
          WHERE r.rolname=current_user
        `;
        assertInstallationDatabase(this.config.installationBinding,evidence);
      }else{
        // A tenant-enrolled database cannot be started in legacy mode just
        // because an installation environment file was omitted.
        const enrolled=await this.$queryRaw<{id:string}[]>`SELECT id FROM "InstallationIdentity" WHERE id='main'`;
        if(enrolled.length)throw new Error("iCommercePlux installation identity configuration required");
      }
    } catch (error) {
      await this.$disconnect();
      throw error;
    }
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
@Global()
@Module({ providers: [Database], exports: [Database] })
export class DatabaseModule {}
