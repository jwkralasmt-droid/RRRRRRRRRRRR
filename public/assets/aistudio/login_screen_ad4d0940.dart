import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config.dart';
import '../services/auth_service.dart';
import '../theme.dart';
import '../widgets/joker_avatar.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _joker = JokerController();
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _pass = TextEditingController();
  final _confirm = TextEditingController();
  final _nameF = FocusNode();
  final _phoneF = FocusNode();
  final _passF = FocusNode();
  final _confirmF = FocusNode();
  bool _signup = false;
  bool _obscure = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _name.addListener(_look);
    _phone.addListener(_look);
    for (final f in [_nameF, _phoneF, _passF, _confirmF]) {
      f.addListener(_sync);
    }
  }

  @override
  void dispose() {
    for (final c in [_name, _phone, _pass, _confirm]) {
      c.dispose();
    }
    for (final f in [_nameF, _phoneF, _passF, _confirmF]) {
      f.dispose();
    }
    _joker.dispose();
    super.dispose();
  }

  /// ربط الجوكر بالحقل المركَّز: كلمة المرور ← يغطي عينيه (ما دامت مخفية)
  void _sync() {
    final onPass = _passF.hasFocus || _confirmF.hasFocus;
    _joker.coverEyes(onPass && _obscure);
    _look();
  }

  /// ربط نظر الجوكر بموضع الكتابة في الاسم/الهاتف
  void _look() {
    if (_phoneF.hasFocus) {
      final p = (_phone.text.length / 9).clamp(0.0, 1.0);
      _joker.lookAt(-1 + 2 * p); // الرقم يُكتب من اليسار لليمين
    } else if (_nameF.hasFocus) {
      final p = (_name.text.length / 18).clamp(0.0, 1.0);
      _joker.lookAt(1 - 2 * p); // الاسم العربي من اليمين لليسار
    } else if (!(_passF.hasFocus || _confirmF.hasFocus)) {
      _joker.lookAt(0);
    }
  }

  void _toggleObscure() {
    setState(() => _obscure = !_obscure);
    _sync();
  }

  void _switchMode(bool signup) {
    if (_signup == signup) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _signup = signup;
      _error = null;
    });
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() => _error = null);
    if (!_form.currentState!.validate()) {
      _joker.fail();
      return;
    }
    setState(() => _busy = true);
    final local = AuthService.normalizePhone(_phone.text);
    final err = _signup
        ? await AuthService.signUp(
            name: _name.text.trim(), localPhone: local, password: _pass.text)
        : await AuthService.signIn(localPhone: local, password: _pass.text);
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = err;
    });
    if (err == null) {
      _joker.success();
    } else {
      _joker.fail();
    }
  }

  void _forgot() {
    final local = AuthService.normalizePhone(_phone.text);
    final msg = 'السلام عليكم، نسيت كلمة مرور حسابي في تطبيق جوكر العاصمة.'
        '${local.isEmpty ? '' : '\nرقم هاتفي: +967$local'}';
    showModalBottomSheet(
      context: context,
      showDragHandle: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('استعادة كلمة المرور',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
            const SizedBox(height: 8),
            const Text(
                'لحماية حسابك، يتحقق المطعم من هويتك أولاً ثم يعيّن لك كلمة مرور جديدة. '
                'اضغط الزر لإرسال طلبك على واتساب.'),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                    backgroundColor: AppColors.lime,
                    padding: const EdgeInsets.symmetric(vertical: 14)),
                onPressed: () async {
                  final uri = Uri.parse(
                      'https://wa.me/${AppConfig.whatsappIntl}?text=${Uri.encodeComponent(msg)}');
                  try {
                    await launchUrl(uri, mode: LaunchMode.externalApplication);
                  } catch (_) {}
                  if (ctx.mounted) Navigator.pop(ctx);
                },
                icon: const Icon(Icons.send),
                label: const Text('إرسال الطلب عبر واتساب'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  InputDecoration _dec(String label, IconData icon, {Widget? suffix}) {
    return InputDecoration(
      labelText: label,
      prefixIcon: Icon(icon),
      suffixIcon: suffix,
      filled: true,
      fillColor: Colors.grey.shade100,
      border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14), borderSide: BorderSide.none),
      focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: AppColors.orange, width: 2)),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                children: [
                  JokerAvatar(controller: _joker, height: 170),
                  const SizedBox(height: 4),
                  const Text('جوكر العاصمة',
                      style: TextStyle(fontWeight: FontWeight.w800, fontSize: 24)),
                  Text(
                    _signup ? 'أنشئ حسابك وابدأ الطلب' : 'سجّل دخولك لتطلب وجبتك',
                    style: const TextStyle(color: Colors.black54),
                  ),
                  const SizedBox(height: 16),
                  _tabs(),
                  const SizedBox(height: 16),
                  Form(
                    key: _form,
                    child: Column(children: [
                      AnimatedSize(
                        duration: const Duration(milliseconds: 250),
                        alignment: Alignment.topCenter,
                        child: _signup
                            ? Padding(
                                padding: const EdgeInsets.only(bottom: 12),
                                child: TextFormField(
                                  controller: _name,
                                  focusNode: _nameF,
                                  textInputAction: TextInputAction.next,
                                  decoration: _dec('الاسم الكامل', Icons.person_outline),
                                  validator: (v) => (v == null || v.trim().length < 3)
                                      ? 'أدخل اسمك الكامل'
                                      : null,
                                ),
                              )
                            : const SizedBox(width: double.infinity),
                      ),
                      Directionality(
                        textDirection: TextDirection.ltr,
                        child: TextFormField(
                          controller: _phone,
                          focusNode: _phoneF,
                          keyboardType: TextInputType.phone,
                          textInputAction: TextInputAction.next,
                          inputFormatters: [
                            FilteringTextInputFormatter.allow(RegExp('[0-9\u0660-\u0669]')),
                            LengthLimitingTextInputFormatter(14),
                          ],
                          decoration: _dec('رقم الهاتف', Icons.phone_iphone)
                              .copyWith(prefixText: '+967  ', hintText: '7X XXX XXXX'),
                          validator: (v) {
                            final l = AuthService.normalizePhone(v ?? '');
                            if (l.isEmpty) return 'أدخل رقم هاتفك';
                            if (!AuthService.isValidYemeniMobile(l)) {
                              return 'رقم غير صحيح: 9 أرقام تبدأ بـ 77 أو 78 أو 73 أو 71 أو 70';
                            }
                            return null;
                          },
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _pass,
                        focusNode: _passF,
                        obscureText: _obscure,
                        textInputAction:
                            _signup ? TextInputAction.next : TextInputAction.done,
                        onFieldSubmitted: (_) {
                          if (!_signup) _submit();
                        },
                        decoration: _dec('كلمة المرور', Icons.lock_outline,
                            suffix: IconButton(
                              tooltip: _obscure ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور',
                              icon: Icon(_obscure
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined),
                              onPressed: _toggleObscure,
                            )),
                        validator: (v) {
                          if (v == null || v.isEmpty) return 'أدخل كلمة المرور';
                          if (_signup && v.length < 6) {
                            return 'كلمة المرور 6 أحرف أو أرقام على الأقل';
                          }
                          return null;
                        },
                      ),
                      AnimatedSize(
                        duration: const Duration(milliseconds: 250),
                        alignment: Alignment.topCenter,
                        child: _signup
                            ? Padding(
                                padding: const EdgeInsets.only(top: 12),
                                child: TextFormField(
                                  controller: _confirm,
                                  focusNode: _confirmF,
                                  obscureText: _obscure,
                                  textInputAction: TextInputAction.done,
                                  onFieldSubmitted: (_) => _submit(),
                                  decoration: _dec('تأكيد كلمة المرور', Icons.lock_reset),
                                  validator: (v) =>
                                      v != _pass.text ? 'كلمتا المرور غير متطابقتين' : null,
                                ),
                              )
                            : const SizedBox(width: double.infinity),
                      ),
                    ]),
                  ),
                  if (_error != null)
                    Container(
                      width: double.infinity,
                      margin: const EdgeInsets.only(top: 12),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.red.withOpacity(0.08),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.red.withOpacity(0.4)),
                      ),
                      child: Text(_error!,
                          style: const TextStyle(color: AppColors.red, fontWeight: FontWeight.w600)),
                    ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.red,
                        padding: const EdgeInsets.symmetric(vertical: 15),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox(
                              width: 22,
                              height: 22,
                              child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                          : Text(_signup ? 'إنشاء الحساب' : 'تسجيل الدخول',
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                    ),
                  ),
                  if (!_signup)
                    TextButton(onPressed: _forgot, child: const Text('نسيت كلمة المرور؟')),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _tabs() {
    Widget tab(String t, bool on, VoidCallback f) => Expanded(
          child: GestureDetector(
            onTap: f,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              padding: const EdgeInsets.symmetric(vertical: 11),
              decoration: BoxDecoration(
                color: on ? AppColors.red : Colors.transparent,
                borderRadius: BorderRadius.circular(12),
              ),
              alignment: Alignment.center,
              child: Text(t,
                  style: TextStyle(
                      fontWeight: FontWeight.w800,
                      color: on ? Colors.white : AppColors.dark)),
            ),
          ),
        );
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
          color: Colors.grey.shade100, borderRadius: BorderRadius.circular(16)),
      child: Row(children: [
        tab('تسجيل الدخول', !_signup, () => _switchMode(false)),
        tab('حساب جديد', _signup, () => _switchMode(true)),
      ]),
    );
  }
}
