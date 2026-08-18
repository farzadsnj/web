import React from "react";

/**
 * Without a boundary a render-time error unmounts the whole tree and leaves a
 * blank page with nothing but a console message.
 */
export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled render error:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="center">
        <div className="card">
          <h2>Something went wrong</h2>
          <div className="error">{this.state.error.message || String(this.state.error)}</div>
          <button onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      </div>
    );
  }
}
