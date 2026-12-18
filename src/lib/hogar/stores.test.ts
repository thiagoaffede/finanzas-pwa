import { afterEach, describe, expect, it, vi } from "vitest";
import { resetVitalLock, StoreLockedError, VITAL_LOCKED_MESSAGE, vitalSearch } from "./stores";

afterEach(() => {
  vi.unstubAllGlobals();
  resetVitalLock();
});

describe("Vital pide iniciar sesión", () => {
  it("un 401 corta Vital por un rato y avisa sin repetir pedidos", async () => {
    const fetchMock = vi.fn(async () => new Response("Unauthorized", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(vitalSearch("sal fina")).rejects.toBeInstanceOf(StoreLockedError);
    await expect(vitalSearch("mayonesa")).rejects.toThrow(VITAL_LOCKED_MESSAGE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("otros errores no cortan Vital", async () => {
    const fetchMock = vi.fn(async () => new Response("x", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(vitalSearch("sal")).rejects.toThrow("respondió 500");
    await expect(vitalSearch("sal")).rejects.toThrow("respondió 500");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
