import type { Context, Env as HonoEnv } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { STATUS_CODES } from "../constants/status-codes";

type ApiResponseParams<T> = {
  success: boolean;
  message: string;
  statusCode: ContentfulStatusCode;
  data?: T | null;
  errors?: unknown;
};

export class ApiResponse<T = unknown> {
  public readonly success: boolean;
  public readonly message: string;
  public readonly statusCode: ContentfulStatusCode;
  public readonly data?: T | null;
  public readonly errors?: unknown;

  constructor({
    success,
    message,
    statusCode,
    data,
    errors
  }: ApiResponseParams<T>) {
    this.success = success;
    this.message = message;
    this.statusCode = statusCode;
    this.data = data;
    this.errors = errors;
  }

  send<E extends HonoEnv>(c: Context<E>): Response {
    return c.json({
      success: this.success,
      message: this.message,
      statusCode: this.statusCode,
      ...(this.data !== undefined && { data: this.data }),
      ...(this.errors !== undefined && { errors: this.errors })
    }, this.statusCode);
  }

  static Success<E extends HonoEnv, T>(
    c: Context<E>,
    message: string,
    data?: T,
    statusCode: ContentfulStatusCode = STATUS_CODES.OK
  ): Response {
    return new ApiResponse<T>({
      success: true,
      message,
      data,
      statusCode
    }).send(c);
  }

  static ok<E extends HonoEnv, T>(c: Context<E>, message = "OK", data?: T) {
    return ApiResponse.Success(c, message, data, STATUS_CODES.OK);
  }

  static created<E extends HonoEnv, T>(
    c: Context<E>,
    message = "Created",
    data?: T
  ) {
    return ApiResponse.Success(c, message, data, STATUS_CODES.CREATED);
  }

  static Error<E extends HonoEnv>(
    c: Context<E>,
    message: string,
    statusCode: ContentfulStatusCode = STATUS_CODES.INTERNAL_SERVER_ERROR,
    errors?: unknown
  ): Response {
    return new ApiResponse({
      success: false,
      message,
      statusCode,
      errors
    }).send(c);
  }

  static badRequest<E extends HonoEnv>(
    c: Context<E>,
    message = "Bad request",
    errors?: unknown
  ) {
    return ApiResponse.Error(c, message, STATUS_CODES.BAD_REQUEST, errors);
  }

  static unauthorized<E extends HonoEnv>(
    c: Context<E>,
    message = "Unauthorized",
    errors?: unknown
  ) {
    return ApiResponse.Error(c, message, STATUS_CODES.UNAUTHORIZED, errors);
  }

  static notFound<E extends HonoEnv>(
    c: Context<E>,
    message = "Not found",
    errors?: unknown
  ) {
    return ApiResponse.Error(c, message, STATUS_CODES.NOT_FOUND, errors);
  }

  static conflict<E extends HonoEnv>(
    c: Context<E>,
    message = "Conflict",
    errors?: unknown
  ) {
    return ApiResponse.Error(c, message, STATUS_CODES.CONFLICT, errors);
  }

  static forbidden<E extends HonoEnv>(
    c: Context<E>,
    message = "Forbidden",
    errors?: unknown
  ) {
    return ApiResponse.Error(c, message, STATUS_CODES.FORBIDDEN, errors);
  }

  static unprocessable<E extends HonoEnv>(
    c: Context<E>,
    message = "Unprocessable entity",
    errors?: unknown
  ) {
    return ApiResponse.Error(
      c,
      message,
      STATUS_CODES.UNPROCESSABLE_ENTITY,
      errors
    );
  }
}