export type ReportActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      code: string;
      message: string;
      retryAfterSeconds?: number;
    };
