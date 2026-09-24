import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tabla `tasks`. Los nombres de PK/FK/índice son los que TypeORM deriva por
 * sha1 (ver la nota de la migración base) para que `migration:generate` no
 * proponga recrearlos.
 */
export class CreateTasks1788480000000 implements MigrationInterface {
  name = 'CreateTasks1788480000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "tasks" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "title" character varying(200) NOT NULL,
        "description" text,
        "priority" character varying(10) NOT NULL DEFAULT 'media',
        "due_at" TIMESTAMP WITH TIME ZONE,
        "remind_at" TIMESTAMP WITH TIME ZONE,
        "reminded_at" TIMESTAMP WITH TIME ZONE,
        "status" character varying(10) NOT NULL DEFAULT 'pendiente',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "completed_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_8d12ff38fcc62aaba2cab748772" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_db55af84c226af9dce09487b61" ON "tasks" ("user_id")`);
    await queryRunner.query(`
      ALTER TABLE "tasks" ADD CONSTRAINT "FK_db55af84c226af9dce09487b61b"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "tasks" DROP CONSTRAINT "FK_db55af84c226af9dce09487b61b"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_db55af84c226af9dce09487b61"`);
    await queryRunner.query(`DROP TABLE "tasks"`);
  }
}
