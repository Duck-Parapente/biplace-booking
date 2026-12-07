import {
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export const PACK_FLIGHT_LOG_START_DATE = '2026-03-01';

export class CreatePackDto {
  @IsBoolean()
  @IsOptional()
  isArchived?: boolean;

  @IsNotEmpty()
  @IsUUID()
  ownerId!: string;

  @IsNotEmpty()
  @IsString()
  label!: string;

  @IsNumber()
  @IsOptional()
  flightsHours?: number;

  @IsNumber()
  @IsOptional()
  flightsCount?: number;

  @IsString()
  @IsOptional()
  description?: string | null;

  @IsString()
  @IsOptional()
  details?: string | null;

  @IsDateString()
  @IsOptional()
  lastControlDate?: string | null;

  @IsDateString()
  @IsOptional()
  lastRescueFoldingDate?: string | null;
}

export class UpdatePackDto {
  @IsBoolean()
  @IsOptional()
  isArchived?: boolean;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsString()
  label?: string;

  @IsNumber()
  @IsOptional()
  flightsHours?: number;

  @IsNumber()
  @IsOptional()
  flightsCount?: number;

  @IsString()
  @IsOptional()
  description?: string | null;

  @IsString()
  @IsOptional()
  details?: string | null;

  @IsDateString()
  @IsOptional()
  lastControlDate?: string | null;

  @IsDateString()
  @IsOptional()
  lastRescueFoldingDate?: string | null;
}

export class CreatePackNoteDto {
  @IsNotEmpty()
  @IsString()
  content!: string;
}

export class UpdatePackNoteDto {
  @IsNotEmpty()
  @IsString()
  content!: string;
}

export class PackNoteDto {
  @IsNotEmpty()
  @IsUUID()
  id!: string;

  @IsNotEmpty()
  @IsUUID()
  packId!: string;

  @IsNotEmpty()
  @IsString()
  content!: string;

  @IsNotEmpty()
  @IsDateString()
  createdAt!: string;

  @IsNotEmpty()
  @IsUUID()
  createdById!: string;
}

export class PackDto {
  @IsBoolean()
  @IsNotEmpty()
  isArchived!: boolean;

  @IsUUID()
  @IsNotEmpty()
  id!: string;

  @IsNotEmpty()
  @IsUUID()
  ownerId!: string;

  @IsNotEmpty()
  @IsString()
  label!: string;

  @IsNumber()
  @IsNotEmpty()
  flightsHours!: number;

  @IsNumber()
  @IsNotEmpty()
  flightsCount!: number;

  @IsString()
  @IsOptional()
  description?: string | null;

  @IsString()
  @IsOptional()
  details?: string | null;

  @IsDateString()
  @IsOptional()
  lastControlDate?: string | null;

  @IsDateString()
  @IsOptional()
  lastRescueFoldingDate?: string | null;

  @IsNumber()
  @IsNotEmpty()
  order!: number;
}
