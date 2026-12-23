import { useSyncExternalStore } from 'react';

// Nothing to subscribe to: being on the client never changes.
const subscribe = () => () => {};

/**
 * Hook to track if the component has mounted on the client.
 * Useful for avoiding hydration mismatches with SSR/SSG: false on the server
 * and while hydrating, then true (React renders again after hydration).
 */
export default function useHasMounted(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => true,
        () => false
    );
}
