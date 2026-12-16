import { useRegisterSW } from 'virtual:pwa-register/react'

/** Says when the app has been stored for offline use, and offers a new version without forcing it on anyone. */
export function UpdateNotice() {
  const {
    needRefresh: [needsReload],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()

  return (
    <div role="status" className="notice">
      {needsReload ? (
        <p>
          A new version is ready. Reloading clears the rooms you tapped.
          <button type="button" className="button" onClick={() => updateServiceWorker(true)}>
            Reload
          </button>
        </p>
      ) : (
        offlineReady && (
          <p>
            PlanFlow now works offline too.
            <button type="button" className="button" onClick={() => setOfflineReady(false)}>
              OK
            </button>
          </p>
        )
      )}
    </div>
  )
}
