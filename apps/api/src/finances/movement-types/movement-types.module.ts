import { Module } from "@nestjs/common";
import { MovementTypesController } from "./movement-types.controller";
import { MovementTypesRepository } from "./movement-types.repository";
import { MovementTypesService } from "./movement-types.service";

@Module({
  controllers: [MovementTypesController],
  providers: [MovementTypesService, MovementTypesRepository],
  exports: [MovementTypesService],
})
export class MovementTypesModule {}
