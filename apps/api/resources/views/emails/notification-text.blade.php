{!! $title !!}

@if ($recipientName !== '')
مرحباً {!! $recipientName !!}،
@endif
{!! $body !!}
@if ($code)

{!! $code !!}
@endif
@foreach ($details as [$label, $value])

{!! $label !!}: {!! $value !!}
@endforeach
@if ($actionUrl)

{!! $actionLabel !!}: {!! $actionUrl !!}
@endif

{!! $tenantName !!} — منصة سحابة
