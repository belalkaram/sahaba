<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }}</title>
</head>
<body style="margin:0;padding:0;background:#F4F3EF;font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:#121A18;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F3EF;">
    <tr>
        <td align="center" style="padding:32px 12px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="max-width:560px;background:#FFFFFF;border:1px solid #E6E4DD;border-radius:16px;text-align:right;">
                <tr>
                    <td style="height:6px;font-size:0;line-height:0;background:{{ $brandColor }};border-radius:16px 16px 0 0;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="center" style="padding:28px 32px 8px;">
                        <img src="{{ $message->embed(resource_path('images/email-logo.png')) }}" width="96" height="63" alt="سحابة" style="display:block;border:0;width:96px;height:auto;">
                        <p style="margin:12px 0 0;font-size:13px;font-weight:bold;color:#6E7670;">{{ $tenantName }}</p>
                    </td>
                </tr>
                <tr>
                    <td style="padding:16px 32px 28px;">
                        <h1 style="margin:0 0 16px;font-size:21px;line-height:1.5;color:#121A18;">{{ $title }}</h1>
                        @if ($recipientName !== '')
                            <p style="margin:0 0 8px;font-size:15px;color:#525B56;">مرحباً {{ $recipientName }}،</p>
                        @endif
                        <p style="margin:0;font-size:15px;line-height:1.9;color:#2E3733;">{{ $body }}</p>

                        @if ($code)
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;">
                                <tr>
                                    <td align="center" dir="ltr" style="padding:18px;background:#EEF6F3;border:1px dashed {{ $brandColor }};border-radius:12px;font-size:32px;font-weight:bold;letter-spacing:10px;font-family:Consolas,'Courier New',monospace;color:#0B3D35;">{{ $code }}</td>
                                </tr>
                            </table>
                        @endif

                        @if ($details)
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;background:#F8F8F6;border:1px solid #EDEBE5;border-radius:12px;">
                                @foreach ($details as [$label, $value])
                                    <tr>
                                        <td style="padding:12px 16px;{{ $loop->last ? '' : 'border-bottom:1px solid #EDEBE5;' }}">
                                            <span style="display:block;font-size:12px;color:#6E7670;">{{ $label }}</span>
                                            <span style="display:block;margin-top:2px;font-size:14px;font-weight:bold;color:#121A18;">{{ $value }}</span>
                                        </td>
                                    </tr>
                                @endforeach
                            </table>
                        @endif

                        @if ($actionUrl)
                            <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:24px auto 0;">
                                <tr>
                                    <td align="center" style="background:{{ $brandColor }};border-radius:10px;">
                                        <a href="{{ $actionUrl }}" style="display:inline-block;padding:13px 34px;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">{{ $actionLabel }}</a>
                                    </td>
                                </tr>
                            </table>
                            <p style="margin:16px 0 0;font-size:12px;color:#6E7670;text-align:center;">لو الزرار ما اشتغلش، انسخ الرابط ده:</p>
                            <p dir="ltr" style="margin:4px 0 0;font-size:12px;text-align:center;word-break:break-all;"><a href="{{ $actionUrl }}" style="color:{{ $brandColor }};">{{ $actionUrl }}</a></p>
                        @endif
                    </td>
                </tr>
                <tr>
                    <td align="center" style="padding:16px 32px 24px;border-top:1px solid #F0EEE8;font-size:12px;line-height:1.8;color:#8A918C;">
                        منصة سحابة التعليمية<br>
                        <a href="{{ $siteUrl }}" style="color:#8A918C;">{{ preg_replace('#^https?://#', '', $siteUrl) }}</a>
                    </td>
                </tr>
            </table>
        </td>
    </tr>
</table>
</body>
</html>
