import { Equals, IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(72) // límite práctico de bcrypt
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @Equals(true, { message: 'Debes aceptar los Términos y la Política de tratamiento de datos.' })
  acceptTerms: boolean;
}

// Lista IANA del runtime; 'America/Bogota' se agrega por si algún runtime la trae como alias.
const VALID_TIME_ZONES = (Intl as unknown as { supportedValuesOf(key: string): string[] })
  .supportedValuesOf('timeZone')
  .concat('America/Bogota');

export class ProfileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  occupation: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  goals: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  workSchedule: string;

  @IsString()
  @IsIn(VALID_TIME_ZONES, {
    message: 'La zona horaria no es válida.',
  })
  timeZone: string;
}
