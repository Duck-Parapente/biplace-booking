import {
  ArrayMinSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  Min,
  Max,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateReservationWishDto {
  @IsNotEmpty()
  @IsDateString()
  startingDate!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMinSize(1)
  @IsString({ each: true })
  packChoices!: string[];

  @IsOptional()
  @IsString()
  publicComment?: string;
}

export enum ReservationContext {
  TRAINING = 'TRAINING',
  CLASSIC = 'CLASSIC',
}

export class CreateReservationDto {
  @IsNotEmpty()
  @IsDateString()
  startingDate!: string;

  @IsUUID()
  @IsNotEmpty()
  packId!: string;

  @IsUUID()
  @IsOptional()
  userId?: string;

  @IsOptional()
  @IsString()
  publicComment?: string;

  @IsNotEmpty()
  @IsEnum(ReservationContext)
  context!: ReservationContext;
}

export class FlightLogInputDto {
  @IsInt()
  @Min(0)
  @Max(2147483647)
  flightTimeMinutes!: number;

  @IsInt()
  @Min(0)
  @Max(2147483647)
  flightsCount!: number;

  @IsOptional()
  @IsString()
  packNote?: string;

  @IsOptional()
  @IsBoolean()
  shouldWarnPackOwner?: boolean;
}

export class CloseReservationDto {
  // Older clients submit one last log when closing.
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  flightTimeMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  flightsCount?: number;

  @IsOptional()
  @IsString()
  packNote?: string;

  @IsNotEmpty()
  @IsBoolean()
  shouldWarnPackOwner!: boolean;
}

export class UpdateReservationDto {
  @IsNotEmpty()
  @IsInt()
  manualCost!: number;
}
