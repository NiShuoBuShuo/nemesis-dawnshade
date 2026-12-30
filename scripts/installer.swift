import AppKit

// Finder uses logical points. Export both scales for a multi-resolution TIFF.
let art = NSImage(contentsOfFile:"assets/sprites/happy.png")!
let ring = NSImage(contentsOfFile:"assets/vfx/vfx_thorns_ring.png")!
let width = 720, height = 420
func ink(_ rgb: Int, _ alpha: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat(rgb >> 16)/255, green: CGFloat((rgb >> 8) & 255)/255,
            blue: CGFloat(rgb & 255)/255, alpha: alpha)
}
for scale in [1,2] {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:width*scale, pixelsHigh:height*scale,
        bitsPerSample:8, samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB,
        bytesPerRow:0,bitsPerPixel:0)!
    let graphics = NSGraphicsContext(bitmapImageRep:bitmap)!
    NSGraphicsContext.current = graphics
    graphics.cgContext.scaleBy(x:CGFloat(scale),y:CGFloat(scale))
    graphics.imageInterpolation = .high
    let page = NSRect(x:0,y:0,width:width,height:height)
    NSGradient(colors:[ink(0xfaf7ff),ink(0xeee7fc),ink(0xc1a6e9)])!.draw(in:page,angle:0)
    func label(_ str:String,_ x:CGFloat,_ y:CGFloat,_ size:CGFloat,_ color:Int,_ weight:NSFont.Weight,spacing:CGFloat=0){
        (str as NSString).draw(at:NSPoint(x:x,y:y),withAttributes:[
            .font:NSFont.systemFont(ofSize:size,weight:weight),.foregroundColor:ink(color),.kern:spacing])
    }
    ring.draw(in:NSRect(x:361,y:-6,width:433,height:433),from:.zero,operation:.sourceOver,fraction:0.28)
    art.draw(in:NSRect(x:365,y:15,width:390,height:390))
    label("✦   D A W N S H A D E",55,361,12,0x7958a0,.semibold)
    label("奈美西斯 · 曜影",52,307,32,0x342249,.semibold,spacing:1)
    label("将左侧图标拖入右侧「应用程序」文件夹",54,271,15,0x59426f,.medium)
    let arrow = NSBezierPath()
    arrow.move(to:NSPoint(x:196,y:178));arrow.line(to:NSPoint(x:264,y:178))
    arrow.move(to:NSPoint(x:251,y:190));arrow.line(to:NSPoint(x:264,y:178));arrow.line(to:NSPoint(x:251,y:166))
    arrow.lineWidth=3;arrow.lineCapStyle = .round;arrow.lineJoinStyle = .round
    ink(0x8961b4).setStroke();arrow.stroke()
    label("安装完成后，从「应用程序」打开桌宠。",54,36,13,0x66507f,.regular)
    graphics.flushGraphics()
    let path=CommandLine.arguments[1]+(scale==1 ? "/install.png" : "/install@2x.png")
    try bitmap.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:path))
}
