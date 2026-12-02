import React from "react";

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : "Lỗi không xác định",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-6 dark:bg-gray-950">
          <div className="w-full max-w-md rounded-xl border border-[#CBD7E4] bg-white p-6 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <h1 className="text-lg font-bold text-[#0F172A] dark:text-gray-100">
              Đã xảy ra sự cố hiển thị
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-gray-400">
              Hệ thống gặp lỗi tạm thời khi xử lý giao diện. Dữ liệu biểu mẫu đã được lưu nháp tự động trên trình duyệt.
            </p>
            {this.state.errorMessage && (
              <pre className="mt-4 max-h-28 overflow-auto rounded-lg border border-[#E3EAF2] bg-[#F7F9FC] p-3 text-left font-mono text-[11px] text-[#475569] dark:border-gray-800 dark:bg-gray-800 dark:text-gray-300">
                {this.state.errorMessage}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-[#002855] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#004B87] dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              Tải lại ứng dụng
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}