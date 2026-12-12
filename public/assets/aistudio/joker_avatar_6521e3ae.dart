import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';

/// حالات مزاج الشخصية
enum JokerMood { neutral, happy, sad }

/// "آلة الحالات" لشخصية الجوكر. الشاشة تتحكم بها عبر هذه الدوال فقط:
///   lookAt(x)      ← اتجاه النظر (-1 يسار ... +1 يمين) أثناء كتابة الاسم/الهاتف
///   coverEyes(b)   ← رفع اليدين لتغطية العينين عند كلمة المرور
///   success()/fail() ← تفاعل قصير عند نجاح أو فشل العملية
/// عند الانتقال لاحقاً إلى Rive: كل دالة تقابل Input في ملف .riv (انظر README).
class JokerController extends ChangeNotifier {
  double lookX = 0;
  double lookY = 0.35;
  bool handsUp = false;
  JokerMood mood = JokerMood.neutral;
  int fxId = 0;
  Timer? _timer;

  double get smile {
    switch (mood) {
      case JokerMood.happy:
        return 1.0;
      case JokerMood.sad:
        return -1.0;
      case JokerMood.neutral:
        return 0.55;
    }
  }

  void lookAt(double x, {double y = 0.35}) {
    final nx = x.clamp(-1.0, 1.0).toDouble();
    if (nx == lookX && y == lookY) return;
    lookX = nx;
    lookY = y;
    notifyListeners();
  }

  void coverEyes(bool v) {
    if (handsUp == v) return;
    handsUp = v;
    notifyListeners();
  }

  void success() => _react(JokerMood.happy);
  void fail() => _react(JokerMood.sad);

  void _react(JokerMood m) {
    mood = m;
    fxId++;
    notifyListeners();
    _timer?.cancel();
    _timer = Timer(const Duration(milliseconds: 1700), () {
      mood = JokerMood.neutral;
      notifyListeners();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }
}

class JokerAvatar extends StatefulWidget {
  final JokerController controller;
  final double height;
  const JokerAvatar({super.key, required this.controller, this.height = 170});

  @override
  State<JokerAvatar> createState() => _JokerAvatarState();
}

class _JokerAvatarState extends State<JokerAvatar> with TickerProviderStateMixin {
  late final AnimationController _hands =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 380));
  late final CurvedAnimation _handsCurve = CurvedAnimation(
      parent: _hands, curve: Curves.easeOutBack, reverseCurve: Curves.easeInCubic);
  late final AnimationController _fx =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
  late final AnimationController _blink =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 120));
  Timer? _blinkTimer;
  int _seenFx = 0;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onCtl);
    _blinkTimer = Timer.periodic(const Duration(milliseconds: 3400), (_) {
      if (!mounted) return;
      _blink.forward(from: 0).then((_) {
        if (mounted) _blink.reverse();
      });
    });
  }

  void _onCtl() {
    final c = widget.controller;
    if (c.handsUp) {
      _hands.forward();
    } else {
      _hands.reverse();
    }
    if (c.fxId != _seenFx) {
      _seenFx = c.fxId;
      _fx.forward(from: 0);
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onCtl);
    _blinkTimer?.cancel();
    _handsCurve.dispose();
    _hands.dispose();
    _fx.dispose();
    _blink.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    return SizedBox(
      height: widget.height,
      child: AspectRatio(
        aspectRatio: 200 / 190,
        child: ListenableBuilder(
          listenable: c,
          builder: (context, _) => TweenAnimationBuilder<Offset>(
            tween: Tween<Offset>(end: Offset(c.lookX, c.lookY)),
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOut,
            builder: (context, look, _) => TweenAnimationBuilder<double>(
              tween: Tween<double>(end: c.smile),
              duration: const Duration(milliseconds: 260),
              builder: (context, smile, _) => AnimatedBuilder(
                animation: Listenable.merge([_handsCurve, _fx, _blink]),
                builder: (context, _) => CustomPaint(
                  painter: _JokerPainter(
                    look: look,
                    hands: _handsCurve.value,
                    blink: _blink.value,
                    smile: smile,
                    fx: _fx.value,
                    mood: c.mood,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// رسم شخصية "جوكر العاصمة" (شخصية أصلية بألوان هوية المطعم): تاج خس أخضر،
/// أصابع بطاطس برتقالية، وجه كريمي، وابتسامة حمراء عريضة بأسنان بيضاء.
class _JokerPainter extends CustomPainter {
  final Offset look;
  final double hands, blink, smile, fx;
  final JokerMood mood;
  const _JokerPainter({
    required this.look,
    required this.hands,
    required this.blink,
    required this.smile,
    required this.fx,
    required this.mood,
  });

  static const _dark = Color(0xFF1C1C1E);
  static const _cream = Color(0xFFFFE9C2);
  static const _red = Color(0xFFE31E24);
  static const _lime = Color(0xFF95C11F);
  static const _orange = Color(0xFFF39200);

  Paint _fill(Color c) => Paint()..color = c;
  Paint _stroke(double w, [Color c = _dark]) => Paint()
    ..color = c
    ..style = PaintingStyle.stroke
    ..strokeWidth = w
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 200, size.height / 190);

    // حركة قصيرة: هزّ الرأس عند الفشل، قفزة عند النجاح
    double dx = 0, dy = 0;
    if (fx > 0 && fx < 1) {
      if (mood == JokerMood.sad) dx = math.sin(fx * math.pi * 6) * 7 * (1 - fx);
      if (mood == JokerMood.happy) dy = -math.sin(fx * math.pi) * 14;
    }
    canvas.translate(dx, dy);

    // الجسم (سترة حمراء) + ربطة عنق خضراء
    final body = RRect.fromRectAndCorners(
      const Rect.fromLTWH(46, 152, 108, 60),
      topLeft: const Radius.circular(36),
      topRight: const Radius.circular(36),
    );
    canvas.drawRRect(body, _fill(_red));
    canvas.drawRRect(body, _stroke(4));
    final bow = Path()
      ..moveTo(100, 162)
      ..lineTo(82, 153)
      ..lineTo(82, 171)
      ..close()
      ..moveTo(100, 162)
      ..lineTo(118, 153)
      ..lineTo(118, 171)
      ..close();
    canvas.drawPath(bow, _fill(_lime));
    canvas.drawPath(bow, _stroke(2.5));
    canvas.drawCircle(const Offset(100, 162), 4.5, _fill(_dark));

    // أصابع البطاطس خلف الرأس
    const fries = [-0.38, 0.0, 0.38];
    for (var i = 0; i < fries.length; i++) {
      canvas.save();
      canvas.translate(100.0 + (i - 1) * 15, 58);
      canvas.rotate(fries[i]);
      final r = RRect.fromRectAndRadius(
          const Rect.fromLTWH(-6, -52, 12, 56), const Radius.circular(6));
      canvas.drawRRect(r, _fill(_orange));
      canvas.drawRRect(r, _stroke(2.5));
      canvas.restore();
    }

    // الرأس
    canvas.drawCircle(const Offset(100, 98), 62, _fill(_cream));
    canvas.drawCircle(const Offset(100, 98), 62, _stroke(4));

    // تاج الخس
    const leaves = [
      [64.0, 52.0, 17.0],
      [84.0, 40.0, 19.0],
      [110.0, 38.0, 19.0],
      [135.0, 52.0, 17.0],
    ];
    for (final l in leaves) {
      canvas.drawCircle(Offset(l[0], l[1]), l[2], _stroke(6));
    }
    for (final l in leaves) {
      canvas.drawCircle(Offset(l[0], l[1]), l[2], _fill(_lime));
    }

    // الخدّان
    canvas.drawCircle(const Offset(58, 112), 9, _fill(_red.withOpacity(0.35)));
    canvas.drawCircle(const Offset(142, 112), 9, _fill(_red.withOpacity(0.35)));

    // العينان
    for (final ex in const [78.0, 122.0]) {
      final c = Offset(ex, 90);
      final rect = Rect.fromCenter(center: c, width: 26, height: 30 * (1 - blink * 0.92));
      canvas.drawOval(rect, _fill(Colors.white));
      canvas.save();
      canvas.clipPath(Path()..addOval(rect));
      final p = c + Offset(look.dx * 6, look.dy * 5);
      canvas.drawOval(
          Rect.fromCenter(center: p, width: 13, height: 13 * (1 - blink * 0.6)),
          _fill(_dark));
      canvas.drawCircle(p + const Offset(2.2, -2.4), 2.2, _fill(Colors.white));
      canvas.restore();
      canvas.drawOval(rect, _stroke(3));
    }

    // الحاجبان
    final lift = smile < 0 ? -smile * 6 : 0.0;
    final raise = smile > 0.8 ? 3.0 : 0.0;
    Path brow(double x1, double y1, double x2, double y2) => Path()
      ..moveTo(x1, y1)
      ..quadraticBezierTo((x1 + x2) / 2, math.min(y1, y2) - 6, x2, y2);
    canvas.drawPath(brow(64, 70 - raise, 92, 68 - raise - lift), _stroke(4));
    canvas.drawPath(brow(108, 68 - raise - lift, 136, 70 - raise), _stroke(4));

    // الفم
    if (smile > 0.05) {
      final m = Path()
        ..moveTo(60, 116)
        ..quadraticBezierTo(100, 116 + 14 * smile, 140, 116)
        ..quadraticBezierTo(100, 116 + 62 * smile, 60, 116)
        ..close();
      canvas.drawPath(m, _fill(_red));
      canvas.save();
      canvas.clipPath(m);
      final teethBottom = 116 + 12 * smile + 2;
      canvas.drawRect(Rect.fromLTRB(60, 116, 140, teethBottom), _fill(Colors.white));
      for (final x in const [80.0, 100.0, 120.0]) {
        canvas.drawLine(Offset(x, 116), Offset(x, teethBottom), _stroke(1.6));
      }
      canvas.restore();
      canvas.drawPath(m, _stroke(3.5));
    } else {
      final f = Path()
        ..moveTo(72, 128)
        ..quadraticBezierTo(100, 108, 128, 128);
      canvas.drawPath(f, _stroke(9));
      canvas.drawPath(f, _stroke(5, _red));
    }

    // اليدان: تنزلان خارج الإطار وترتفعان لتغطية العينين
    for (final side in const [-1.0, 1.0]) {
      final down = Offset(100 + side * 64, 215);
      final up = Offset(100 + side * 22, 90);
      final c = Offset.lerp(down, up, hands)!;
      canvas.save();
      canvas.translate(c.dx, c.dy);
      canvas.rotate(side * 0.18 * hands);
      final palm = RRect.fromRectAndRadius(
          Rect.fromCenter(center: Offset.zero, width: 42, height: 38),
          const Radius.circular(16));
      final cuff = RRect.fromRectAndRadius(
          const Rect.fromLTWH(-19, 17, 38, 12), const Radius.circular(5));
      canvas.drawRRect(cuff, _fill(_orange));
      canvas.drawRRect(cuff, _stroke(3));
      canvas.drawRRect(palm, _fill(_cream));
      canvas.drawRRect(palm, _stroke(3.5));
      canvas.drawLine(const Offset(-7, -19), const Offset(-7, -4), _stroke(2.5));
      canvas.drawLine(const Offset(7, -19), const Offset(7, -4), _stroke(2.5));
      canvas.restore();
    }

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _JokerPainter o) => true;
}
