/**
 * MOB-1 — if the phone layout throws while drawing, show E-MOB-001 with a
 * retry instead of a blank screen, and record it for the Health page
 * (never fail silently, OBS-1).
 */
import {Component, type ReactNode} from 'react';
import {logEvent} from '../../ops/logEvent';
import {errorCatalog} from '../../ops/errorCatalog';

const MESSAGE = errorCatalog['E-MOB-001']?.user_message ?? "This screen didn't load on your phone.";

export class PhoneErrorBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  componentDidCatch(error: Error) {
    void logEvent({
      feature: 'MOB-1',
      step: 'planner.phone_render_failed',
      outcome: 'failure',
      severity: 'warn',
      errorCode: 'E-MOB-001',
      message: error.message.slice(0, 300),
      metadata: {surface: 'phone', screen: 'planner'},
    });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-[15px] text-neutral-700">{MESSAGE}</p>
        <p className="text-xs text-neutral-400">E-MOB-001</p>
        <button type="button" onClick={() => this.setState({failed: false})} className="min-h-11 px-5 rounded-lg bg-neutral-900 text-white text-sm font-semibold">
          Try again
        </button>
      </div>
    );
  }
}
