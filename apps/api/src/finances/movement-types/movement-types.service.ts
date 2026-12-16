import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  isSystemMovementType,
  isUuid,
  normalizeEmail,
  validateMovementType,
  type CurrentUserResponse,
  type MovementTypeRequest,
  type MovementTypeResponse,
  type MovementTypesResponse,
  type MovementTypeUsageResponse,
} from "@repo/shared";
import type { MovementType } from "../../db/schema";
import { firstError } from "../validation";
import { MovementTypesRepository } from "./movement-types.repository";

const DUPLICATE_NAME = "Ya existe un tipo de movimiento con ese nombre";

@Injectable()
export class MovementTypesService {
  constructor(private readonly movementTypesRepository: MovementTypesRepository) {}

  /**
   * The catalogue is global and only the app owner, the user whose email is
   * FINANCES_OWNER_EMAIL, manages it (spec 2.2). Without it, nobody can.
   */
  canManage(user: CurrentUserResponse): boolean {
    const owner = process.env.FINANCES_OWNER_EMAIL;

    return !!owner && normalizeEmail(owner) === user.email;
  }

  async findAll(user: CurrentUserResponse): Promise<MovementTypesResponse> {
    const types = await this.movementTypesRepository.findAll();

    return { canManage: this.canManage(user), types: types.map(toResponse) };
  }

  /** The type, or `undefined`: for other features that receive a type id. */
  async findOne(id: unknown): Promise<MovementTypeResponse | undefined> {
    if (!isUuid(id)) return undefined;

    const type = await this.movementTypesRepository.findById(id);

    return type && toResponse(type);
  }

  async create(
    user: CurrentUserResponse,
    body: Partial<MovementTypeRequest> | undefined,
  ): Promise<MovementTypeResponse> {
    this.assertOwner(user, "Solo el dueño de la app puede crear tipos de movimiento");
    const type = await this.movementTypesRepository.create(parseBody(body));
    if (!type) throw new ConflictException(DUPLICATE_NAME);

    return toResponse(type);
  }

  async update(
    id: string,
    user: CurrentUserResponse,
    body: Partial<MovementTypeRequest> | undefined,
  ): Promise<MovementTypeResponse> {
    this.assertOwner(user, "Solo el dueño de la app puede editar tipos de movimiento");
    assertEditable(id);
    const type = await this.movementTypesRepository.update(id, parseBody(body));
    if (type === "duplicate") throw new ConflictException(DUPLICATE_NAME);
    if (!type) throw notFound();

    return toResponse(type);
  }

  async usage(id: string, user: CurrentUserResponse): Promise<MovementTypeUsageResponse> {
    if (!(await this.movementTypesRepository.findById(id))) throw notFound();

    return this.movementTypesRepository.usage(id, user.id);
  }

  async remove(id: string, user: CurrentUserResponse): Promise<void> {
    this.assertOwner(user, "Solo el dueño de la app puede eliminar tipos de movimiento");
    assertEditable(id);
    const deleted = await this.movementTypesRepository.delete(id);
    if (deleted === "in_use") {
      throw new ConflictException(
        "El tipo lo usan movimientos o deudas: cambiales el tipo antes de eliminarlo",
      );
    }
    if (!deleted) throw notFound();
  }

  private assertOwner(user: CurrentUserResponse, message: string) {
    if (!this.canManage(user)) throw new ForbiddenException(message);
  }
}

function notFound() {
  return new NotFoundException("El tipo de movimiento no existe");
}

/** The system types respond "not found" to edit and delete (spec 5.4). */
function assertEditable(id: string) {
  if (isSystemMovementType(id)) throw notFound();
}

function parseBody(body: Partial<MovementTypeRequest> | undefined): MovementTypeRequest {
  const data = body ?? {};
  const error = firstError(validateMovementType(data));
  if (error) throw new BadRequestException(error);

  const { name, description, color, excludeFromExpenseCharts } = data as MovementTypeRequest;

  return {
    name: name.trim(),
    description: description.trim(),
    color: color.toUpperCase(),
    excludeFromExpenseCharts,
  };
}

function toResponse(type: MovementType): MovementTypeResponse {
  return {
    id: type.id,
    name: type.name,
    description: type.description,
    color: type.color,
    excludeFromExpenseCharts: type.excludeFromExpenseCharts,
    isSystem: isSystemMovementType(type.id),
    createdAt: type.createdAt.toISOString(),
    updatedAt: type.updatedAt.toISOString(),
  };
}
