import { Type, Transform } from 'class-transformer';
import { MAX_NOTE_LENGTH, MAX_STUDENTS, type RuleInput, type RosterQuery } from 'shared';
import {
  TakeoutMeal,
  TakeoutPermissionStatus,
  TakeoutPermissionType,
  Weekday,
} from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateTakeoutPermissionDto implements RuleInput {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STUDENTS)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  studentIds!: string[];

  @IsEnum(TakeoutPermissionType)
  type!: TakeoutPermissionType;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(Weekday, { each: true })
  weekdays?: Weekday[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(TakeoutMeal, { each: true })
  meals!: TakeoutMeal[];

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NOTE_LENGTH)
  note?: string;
}

export class TakeoutPermissionQueryDto {
  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsOptional()
  @IsEnum(TakeoutPermissionStatus)
  status?: TakeoutPermissionStatus;
}

export class TakeoutRosterQueryDto implements RosterQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  homeroom?: string;
}

export class TakeoutMealQueryDto {
  @IsOptional()
  @IsEnum(TakeoutMeal)
  meal?: TakeoutMeal;
}

export class ConfirmTakeoutPickupDto {
  @IsEnum(TakeoutMeal)
  meal!: TakeoutMeal;

  @IsUUID()
  studentId!: string;
}
