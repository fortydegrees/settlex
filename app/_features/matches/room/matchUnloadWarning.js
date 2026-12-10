export function registerMatchUnloadWarning(target, { playerID, isGameOver }) {
  if (playerID == null || playerID === "" || isGameOver) return undefined;

  return registerUnloadWarning(target);
}

export function registerLobbyUnloadWarning(target, status, seated) {
  if (status === "open" && seated) return registerUnloadWarning(target);
}

function registerUnloadWarning(target) {
  const warnBeforeUnload = (event) => {
    event.preventDefault();
    event.returnValue = true; // Legacy browser support.
  };

  target.addEventListener("beforeunload", warnBeforeUnload);
  return () => target.removeEventListener("beforeunload", warnBeforeUnload);
}
