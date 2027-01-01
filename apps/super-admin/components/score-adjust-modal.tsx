"use client";

import { useEffect, useState } from "react";
import {
  createManualScoreAdjustment,
  searchUsersForScoreAdjustment,
  type ScoreUserOption,
} from "@/app/scores/actions";
import { PlusCircle, Search, Sparkles, X } from "lucide-react";

interface SeasonOption {
  id: string;
  name: string;
  isActive: boolean;
  events: { id: string; name: string }[];
}

interface Props {
  seasons: SeasonOption[];
}

export function ScoreAdjustModal({ seasons }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(
    seasons.find((s) => s.isActive)?.id || seasons[0]?.id || ""
  );
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState<ScoreUserOption[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [selectedUser, setSelectedUser] = useState<ScoreUserOption | null>(null);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const currentSeason = seasons.find((s) => s.id === selectedSeasonId);

  useEffect(() => {
    if (!isOpen || selectedUser) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const matches = await searchUsersForScoreAdjustment(userQuery);
        if (!cancelled) setUserResults(matches);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, selectedUser, userQuery]);

  function closeModal() {
    setIsOpen(false);
    setUserQuery("");
    setUserResults([]);
    setSelectedUser(null);
    setErrors({});
    setGeneralError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedUser) {
      setErrors({ userId: ["User is required"] });
      return;
    }

    setPending(true);
    setErrors({});
    setGeneralError(null);

    const formData = new FormData(e.currentTarget);
    const res = await createManualScoreAdjustment(formData);

    if (res?.error) {
      setErrors(res.error);
      setPending(false);
    } else {
      setPending(false);
      closeModal();
    }
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="btn-ice"
      >
        <PlusCircle className="h-4 w-4" />
        Manual Score Adjustment
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/60">
          <div
            className="panel relative w-full max-w-lg p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border)" }}>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" style={{ color: "var(--ice)" }} />
                <h2 className="text-base font-semibold" style={{ color: "var(--text)" }}>
                  Manual Score Adjustment
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="transition hover:opacity-75"
                style={{ color: "var(--dim)" }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {generalError && (
              <div
                className="mt-3 rounded-lg p-2.5 text-xs"
                style={{
                  backgroundColor: "rgba(255, 107, 107, 0.15)",
                  color: "var(--red)",
                }}
              >
                {generalError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold uppercase tracking-wider" style={{ color: "var(--dim)" }}>
                  Select User <span style={{ color: "var(--red)" }}>*</span>
                </label>
                <input type="hidden" name="userId" value={selectedUser?.id ?? ""} />
                {selectedUser ? (
                  <div
                    className="mt-1 flex items-center justify-between rounded-xl px-3 py-2.5"
                    style={{
                      backgroundColor: "var(--surface-2)",
                      color: "var(--text)",
                      border: "1px solid var(--border-strong)",
                    }}
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-medium">{selectedUser.name}</span>{" "}
                      <span style={{ color: "var(--dim)" }}>
                        ({selectedUser.email})
                        {selectedUser.githubLogin ? ` [@${selectedUser.githubLogin}]` : ""}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(null);
                        setErrors((prev) => ({ ...prev, userId: [] }));
                      }}
                      className="ml-2 shrink-0 transition hover:opacity-75"
                      style={{ color: "var(--dim)" }}
                      aria-label="Clear selected user"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="mt-1">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2"
                        style={{ color: "var(--dim)" }}
                      />
                      <input
                        type="text"
                        value={userQuery}
                        onChange={(e) => setUserQuery(e.target.value)}
                        placeholder="Search by name, @github, or email..."
                        autoComplete="off"
                        className="w-full rounded-xl py-2.5 pr-3 pl-8 focus:outline-none"
                        style={{
                          backgroundColor: "var(--surface-2)",
                          color: "var(--text)",
                          border: "1px solid var(--border-strong)",
                        }}
                      />
                    </div>
                    <div
                      className="mt-1.5 max-h-44 overflow-y-auto rounded-xl border"
                      style={{
                        backgroundColor: "var(--surface-2)",
                        borderColor: "var(--border)",
                      }}
                    >
                      {searchingUsers ? (
                        <p className="px-3 py-2.5" style={{ color: "var(--dim)" }}>
                          Searching users...
                        </p>
                      ) : userResults.length === 0 ? (
                        <p className="px-3 py-2.5" style={{ color: "var(--dim)" }}>
                          No matching users found.
                        </p>
                      ) : (
                        userResults.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setSelectedUser(u);
                              setErrors((prev) => ({ ...prev, userId: [] }));
                            }}
                            className="flex w-full items-center justify-between border-b px-3 py-2 text-left transition last:border-b-0 hover:bg-white/5"
                            style={{ borderColor: "var(--border)", color: "var(--text)" }}
                          >
                            <span className="truncate font-medium">
                              {u.name}
                              {u.githubLogin ? (
                                <span className="ml-1.5 font-normal" style={{ color: "var(--ice)" }}>
                                  @{u.githubLogin}
                                </span>
                              ) : null}
                            </span>
                            <span className="ml-2 shrink-0 truncate" style={{ color: "var(--dim)" }}>
                              {u.email}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
                {errors.userId && errors.userId.length > 0 && (
                  <p className="mt-1" style={{ color: "var(--red)" }}>{errors.userId.join(", ")}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase tracking-wider" style={{ color: "var(--dim)" }}>
                    Season <span style={{ color: "var(--red)" }}>*</span>
                  </label>
                  <select
                    name="seasonId"
                    value={selectedSeasonId}
                    onChange={(e) => setSelectedSeasonId(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl px-3 py-2.5 focus:outline-none"
                    style={{
                      backgroundColor: "var(--surface-2)",
                      color: "var(--text)",
                      border: "1px solid var(--border-strong)",
                    }}
                  >
                    {seasons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.isActive ? "(Active)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold uppercase tracking-wider" style={{ color: "var(--dim)" }}>
                    Event (Optional)
                  </label>
                  <select
                    name="eventId"
                    className="mt-1 w-full rounded-xl px-3 py-2.5 focus:outline-none"
                    style={{
                      backgroundColor: "var(--surface-2)",
                      color: "var(--text)",
                      border: "1px solid var(--border-strong)",
                    }}
                  >
                    <option value="">Season-level</option>
                    {currentSeason?.events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold uppercase tracking-wider" style={{ color: "var(--dim)" }}>
                    Delta <span style={{ color: "var(--red)" }}>*</span>
                  </label>
                  <input
                    type="number"
                    name="delta"
                    required
                    placeholder="+25 or -10"
                    className="mt-1 w-full rounded-xl px-3 py-2.5 font-mono focus:outline-none"
                    style={{
                      backgroundColor: "var(--surface-2)",
                      color: "var(--text)",
                      border: "1px solid var(--border-strong)",
                    }}
                  />
                  {errors.delta && (
                    <p className="mt-1" style={{ color: "var(--red)" }}>{errors.delta.join(", ")}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold uppercase tracking-wider" style={{ color: "var(--dim)" }}>
                    PR # (Optional)
                  </label>
                  <input
                    type="number"
                    name="prNumber"
                    placeholder="e.g. 42"
                    className="mt-1 w-full rounded-xl px-3 py-2.5 font-mono focus:outline-none"
                    style={{
                      backgroundColor: "var(--surface-2)",
                      color: "var(--text)",
                      border: "1px solid var(--border-strong)",
                    }}
                  />
                </div>

                <div>
                  <label className="block font-semibold uppercase tracking-wider" style={{ color: "var(--dim)" }}>
                    Repo (Optional)
                  </label>
                  <input
                    type="text"
                    name="repoFullName"
                    placeholder="org/repo"
                    className="mt-1 w-full rounded-xl px-3 py-2.5 focus:outline-none"
                    style={{
                      backgroundColor: "var(--surface-2)",
                      color: "var(--text)",
                      border: "1px solid var(--border-strong)",
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase tracking-wider" style={{ color: "var(--dim)" }}>
                  Mandatory Audit Reason <span style={{ color: "var(--red)" }}>*</span>
                </label>
                <textarea
                  name="reason"
                  rows={2}
                  required
                  placeholder="Justification for this manual score adjustment (recorded in audit log)..."
                  className="mt-1 w-full rounded-xl p-3 focus:outline-none"
                  style={{
                    backgroundColor: "var(--surface-2)",
                    color: "var(--text)",
                    border: "1px solid var(--border-strong)",
                  }}
                />
                {errors.reason && (
                  <p className="mt-1" style={{ color: "var(--red)" }}>{errors.reason.join(", ")}</p>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="btn-ice text-xs disabled:opacity-50"
                >
                  {pending ? "Applying..." : "Apply Adjustment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
