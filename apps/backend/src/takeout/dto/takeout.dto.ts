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
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateTakeoutPermissionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  studentIds: string[];

  @IsEnum(TakeoutPermissionType)
  type: TakeoutPermissionType;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate: string;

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
  meals: TakeoutMeal[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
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

export class TakeoutMealQueryDto {
  @IsEnum(TakeoutMeal)
  meal: TakeoutMeal;
}

export class ConfirmTakeoutPickupDto {
  @IsEnum(TakeoutMeal)
  meal: TakeoutMeal;

  @IsUUID()
  studentId: string;
}
