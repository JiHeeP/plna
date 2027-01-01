import { timingSafeEqual } from "node:crypto";

/**
 * 서버 전용 API 토큰 인증 공용 가드.
 *
 * 위젯(읽기/쓰기), 브리핑, Claude API가 각자 중복 구현하던
 * 상수 시간 비교(`timingSafeEqual`)와 헤더/쿼리 추출 규칙을 하나로 통합한다.
 */

export type TokenAuthResult =
  | { ok: true; via: "header" | "query" }
  | { ok: false; status: 401 | 503; message: string };

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, "utf8");
  const bufferB = Buffer.from(b, "utf8");
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

export function extractBearerToken(request: Request): string {
  return (
    request.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim() || ""
  );
}

export function extractQueryToken(request: Request, paramName = "token"): string {
  try {
    return new URL(request.url).searchParams.get(paramName)?.trim() || "";
  } catch {
    return "";
  }
}

export interface VerifyTokenOptions {
  expected: string | null;
  allowQuery?: boolean;
  queryParam?: string;
  disabledMessage: string;
  invalidMessage: string;
}

export function verifyTokenRequest(
  request: Request,
  options: VerifyTokenOptions,
): TokenAuthResult {
  if (!options.expected) {
    return {
      ok: false,
      status: 503,
      message: options.disabledMessage,
    };
  }

  const headerToken = extractBearerToken(request);
  const queryToken = options.allowQuery
    ? extractQueryToken(request, options.queryParam)
    : "";
  const via: "header" | "query" = headerToken ? "header" : "query";
  const provided = headerToken || queryToken;

  if (!provided || !timingSafeStringEqual(provided, options.expected)) {
    return {
      ok: false,
      status: 401,
      message: options.invalidMessage,
    };
  }

  return { ok: true, via };
}
