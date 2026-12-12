import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

/// الحسابات: رقم الهاتف اليمني + كلمة مرور.
/// Firebase Auth لا يدعم "هاتف + كلمة مرور" مباشرة، لذلك نحوّل الرقم إلى بريد داخلي ثابت
/// (مثل 771234567@phone.jokercapital.app) ولا يراه العميل.
/// كلمة المرور تُشفَّر (Hash) على سيرفرات Firebase ولا تُحفظ إطلاقاً في Firestore.
class AuthService {
  static FirebaseAuth get _auth => FirebaseAuth.instance;

  static String _latinDigits(String s) {
    const ar = '٠١٢٣٤٥٦٧٨٩';
    final b = StringBuffer();
    for (final ch in s.split('')) {
      final i = ar.indexOf(ch);
      b.write(i >= 0 ? '$i' : ch);
    }
    return b.toString();
  }

  /// يحوّل أي صيغة (+967 77..., 00967..., 077...) إلى الرقم المحلي المكوّن من 9 أرقام.
  static String normalizePhone(String input) {
    var d = _latinDigits(input).replaceAll(RegExp(r'\D'), '');
    if (d.startsWith('00967')) {
      d = d.substring(5);
    } else if (d.startsWith('967')) {
      d = d.substring(3);
    }
    if (d.length == 10 && d.startsWith('0')) d = d.substring(1);
    return d;
  }

  /// رقم يمني محمول: 9 أرقام يبدأ بـ 70 أو 71 أو 73 أو 77 أو 78
  static bool isValidYemeniMobile(String local) =>
      RegExp(r'^(70|71|73|77|78)\d{7}$').hasMatch(local);

  static String emailFor(String local) => '$local@phone.jokercapital.app';

  /// يرجع null عند النجاح، أو رسالة خطأ بالعربية.
  static Future<String?> signUp({
    required String name,
    required String localPhone,
    required String password,
  }) async {
    try {
      final cred = await _auth.createUserWithEmailAndPassword(
          email: emailFor(localPhone), password: password);
      await cred.user?.updateDisplayName(name);
      try {
        await FirebaseFirestore.instance.collection('users').doc(cred.user!.uid).set({
          'name': name,
          'phone': '+967$localPhone',
          'createdAt': FieldValue.serverTimestamp(),
        });
      } catch (_) {
        // الحساب أُنشئ؛ تعذّر حفظ الملف الشخصي (غالباً القواعد غير منشورة بعد)
      }
      return null;
    } on FirebaseAuthException catch (e) {
      return _msg(e);
    } catch (_) {
      return 'حدث خطأ غير متوقع، حاول مرة أخرى';
    }
  }

  static Future<String?> signIn({
    required String localPhone,
    required String password,
  }) async {
    try {
      await _auth.signInWithEmailAndPassword(
          email: emailFor(localPhone), password: password);
      return null;
    } on FirebaseAuthException catch (e) {
      return _msg(e);
    } catch (_) {
      return 'حدث خطأ غير متوقع، حاول مرة أخرى';
    }
  }

  static Future<void> signOut() => _auth.signOut();

  static String _msg(FirebaseAuthException e) {
    switch (e.code) {
      case 'email-already-in-use':
        return 'هذا الرقم مسجّل مسبقاً. سجّل الدخول، أو اضغط «نسيت كلمة المرور؟»';
      case 'weak-password':
        return 'كلمة المرور ضعيفة، اختر 6 أحرف أو أرقام على الأقل';
      case 'invalid-credential':
      case 'wrong-password':
      case 'user-not-found':
        return 'رقم الهاتف أو كلمة المرور غير صحيحة';
      case 'invalid-email':
        return 'رقم الهاتف غير صحيح';
      case 'user-disabled':
        return 'تم إيقاف هذا الحساب، تواصل مع المطعم';
      case 'too-many-requests':
        return 'محاولات كثيرة، انتظر قليلاً ثم أعد المحاولة';
      case 'network-request-failed':
        return 'تعذّر الاتصال بالإنترنت، تحقق من الشبكة';
      case 'operation-not-allowed':
        return 'تسجيل الدخول غير مفعّل بعد: فعّل Email/Password في Firebase';
      default:
        return 'حدث خطأ غير متوقع (${e.code})';
    }
  }
}
