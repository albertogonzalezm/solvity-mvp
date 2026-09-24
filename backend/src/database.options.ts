import { join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { AuthToken } from './auth/auth-token.entity';
import { B2bLead } from './leads/b2b-lead.entity';
import { Task } from './tasks/task.entity';
import { User } from './users/user.entity';

/**
 * Configuración de la base de datos, compartida entre la app (`app.module.ts`,
 * que lee las variables con @nestjs/config) y el CLI de TypeORM
 * (`data-source.ts`, que las lee de process.env). Vive en un solo lugar para
 * que no se desincronicen: si el CLI y la app vieran entidades distintas,
 * `migration:generate` produciría migraciones equivocadas.
 */
export function buildDataSourceOptions(databaseUrl: string | undefined): DataSourceOptions {
  return {
    type: 'postgres',
    url: databaseUrl,
    entities: [User, Task, B2bLead, AuthToken],
    // El glob cubre .js y .ts porque en producción corre el compilado de
    // dist/ y el CLI puede correr sobre src/.
    migrations: [join(__dirname, 'migrations', '*{.ts,.js}')],

    // Las tablas se crean con migraciones, NO con synchronize. Con
    // synchronize: true, un cambio en una entidad puede borrar una columna
    // con datos reales sin preguntar.
    synchronize: false,

    // Un solo Droplet: aplicar las migraciones pendientes al arrancar es lo
    // más simple y evita olvidarse del paso. Con varias instancias esto hay
    // que sacarlo a un paso aparte del despliegue, porque dos procesos
    // arrancando a la vez intentarían migrar en paralelo.
    migrationsRun: true,
  };
}
