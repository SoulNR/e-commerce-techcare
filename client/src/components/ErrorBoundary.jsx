import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Tetap tercatat di Console browser (F12) untuk diagnosis
    console.error('[TechCare] Render error:', error, info?.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleHome = () => {
    window.location.assign('/');
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center px-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-[28px] p-8 sm:p-10 text-center space-y-5">
          <div className="space-y-1.5">
            <p className="text-[12px] font-medium text-[#6E6E73]">TechCare</p>
            <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
              Halaman gagal dimuat.
            </h1>
            <p className="text-[14px] text-[#6E6E73] leading-relaxed">
              Terjadi kendala saat menampilkan halaman ini. Muat ulang, atau kembali ke beranda.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 h-[46px] rounded-[980px] bg-[#1D1D1F] text-white text-[15px] cursor-pointer"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={this.handleHome}
              className="flex-1 h-[46px] rounded-[980px] bg-[#F5F5F7] text-[#1D1D1F] text-[15px] cursor-pointer"
            >
              Ke Beranda
            </button>
          </div>
        </div>
      </div>
    );
  }
}
