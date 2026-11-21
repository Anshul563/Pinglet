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
}