import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración base: crea la tabla `users` exactamente como la venía creando
 * `synchronize: true`, que es lo que se usaba antes de pasar a migraciones.
 *
 * Dos detalles importantes:
 *
 * 1. Los `IF NOT EXISTS` hacen que la migración sea inofensiva en una base
 *    que ya tiene la tabla (la de desarrollo, creada por synchronize). Ahí
 *    no hace nada y solo queda registrada como aplicada. En una base nueva
 *    (producción) sí crea todo.
 *
 * 2. Los nombres raros de las constraints (`PK_a3ff...`, `IDX_9767...`) no
 *    son arbitrarios: TypeORM los deriva de un sha1 del nombre de la tabla y
 *    de las columnas. Hay que usar esos exactos, porque si no, el próximo
 *    `migration:generate` vería nombres distintos a los que él espera y
 *    generaría una migración para borrarlos y volverlos a crear.
 */
export class BaselineUsers1788393600000 implements MigrationInterface {
  name = 'BaselineUsers1788393600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // uuid_generate_v4() vive en esta extensión. TypeORM la instala sola al
    // conectarse, pero la migración la declara para poder correr por su
    // cuenta en una base nueva.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" character varying NOT NULL,
        "passwordHash" character varying NOT NULL,
        "fullName" character varying,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_97672ac88f789774dd47f7c8be" ON "users" ("email")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_97672ac88f789774dd47f7c8be"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
  }
}
