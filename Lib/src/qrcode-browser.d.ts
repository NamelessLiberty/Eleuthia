declare module "qrcode/lib/browser" {
  export interface QRCodeBrowserOptions {
    width?: number
    margin?: number
  }
  const QRCode: {
    toDataURL(text: string, options?: QRCodeBrowserOptions): Promise<string>
  }
  export default QRCode
}
