import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const config = app.get(ConfigService);

  // Admite varios orígenes separados por coma. Sirve, por ejemplo, para
  // probar el frontend a la vez desde el navegador del PC (localhost:5173)
  // y desde el celular en la misma red Wi-Fi (la IP LAN del PC:5173), sin
  // tener que alternar la variable según qué dispositivo estés usando.
  const frontendOrigins = (config.get<string>('FRONTEND_ORIGIN') ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  // En producción Nginx hace de reverse proxy, así que todas las requests
  // llegan desde 127.0.0.1. Sin esto, el rate limiting por IP del login
  // contaría a TODO el mundo como el mismo cliente y bastaría un usuario
  // para bloquear el login de los demás.
  //
  // El valor es el número de proxies de confianza delante de la app: 1 = solo
  // Nginx. Express toma entonces la última IP de X-Forwarded-For. Ponerlo en
  // `true` sería inseguro: cualquiera podría falsificar su IP con un header.
  if (config.get<string>('TRUST_PROXY_HOPS')) {
    app.set('trust proxy', Number(config.get<string>('TRUST_PROXY_HOPS')));
  }

  // En producción el frontend se sirve desde el mismo dominio que la API
  // (Nginx enruta /api al backend), así que no hay petición cross-origin y
  // esto queda inactivo. Sigue haciendo falta en desarrollo, donde Vite
  // corre en el puerto 5173 y el backend en el 3000.
  app.enableCors({
    origin: frontendOrigins,
    methods: ['GET', 'POST', 'DELETE', 'PUT', 'PATCH'],
  });

  // Valida y limpia automáticamente los DTOs de entrada en cada request
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');

  const port = config.get<number>('PORT') ?? 3000;
  // Node ya escucha en todas las interfaces por defecto si no se indica un
  // host; se deja explícito aquí por claridad, no porque cambie el
  // comportamiento. La causa real de que el celular no alcanzara el backend
  // era otra: el frontend apuntaba a "localhost", que en el celular se
  // refiere al propio celular, no al PC — se corrige con VITE_API_URL en
  // frontend/.env.
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`SOLVITY backend escuchando en http://localhost:${port}/api`);
}

bootstrap();
