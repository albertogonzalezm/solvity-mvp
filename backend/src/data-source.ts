import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './database.options';

/**
 * DataSource que usa el CLI de TypeORM (migration:generate / run / revert).
 * El CLI no arranca Nest, así que no pasa por @nestjs/config: las variables
 * las inyecta Node con `--env-file=.env` (ver los scripts de package.json).
 */
export default new DataSource(buildDataSourceOptions(process.env.DATABASE_URL));
