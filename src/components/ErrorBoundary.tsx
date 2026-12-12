import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'حدث خطأ غير متوقع في التطبيق',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141416] p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-6 text-center shadow-sm">
            <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-[#E31E24]/10 text-[#E31E24] flex items-center justify-center text-2xl font-bold">
              !
            </div>
            <h2 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-2">
              تعذّر عرض هذه الصفحة
            </h2>
            <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-5 leading-relaxed">
              حدث خلل مؤقت أثناء الاتصال أو معالجة البيانات. يمكنك إعادة تحميل التطبيق للمتابعة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 px-4 rounded-xl bg-[#E31E24] text-white font-bold text-sm hover:bg-[#C8191F] transition-colors cursor-pointer"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
