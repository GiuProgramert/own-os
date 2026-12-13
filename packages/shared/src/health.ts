/** Response body of `GET /api/health`. */
export interface HealthResponse {
  status: "ok";
  message: string;
  timestamp: string;
}
