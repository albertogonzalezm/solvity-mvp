import { MigrationInterface, QueryRunner } from 'typeorm';

/** Fase 3: perfil de onboarding, aceptación de términos y actividad en `users`; tabla `b2b_leads`. */
export class OnboardingTermsLeads1788566400000 implements MigrationInterface {
  name = 'OnboardingTermsLeads1788566400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD "terms_accepted_at" TIMESTAMP WITH TIME ZONE,
        ADD "occupation" character varying(200),
        ADD "goals" text,
        ADD "work_schedule" character varying(200),
        ADD "time_zone" character varying(64),
        ADD "onboarding_completed_at" TIMESTAMP WITH TIME ZONE,
        ADD "last_seen_at" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      CREATE TABLE "b2b_leads" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company" character varying(200) NOT NULL,
        "employees" character varying(50) NOT NULL,
        "process" text NOT NULL,
        "name" character varying(200) NOT NULL,
        "email" character varying(200) NOT NULL,
        "whatsapp" character varying(50) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_5e80f1798a27d8b6b53b8b931e5" PRIMARY KEY ("id")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "b2b_leads"`);
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN "last_seen_at", DROP COLUMN "onboarding_completed_at", DROP COLUMN "time_zone",
        DROP COLUMN "work_schedule", DROP COLUMN "goals", DROP COLUMN "occupation", DROP COLUMN "terms_accepted_at"
    `);
  }
}
