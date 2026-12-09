<style>
    @page { margin: 28px 0 46px 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "DejaVu Sans", sans-serif; font-size: 10px; color: #1C1C22; }
    .page { padding: 0 40px 20px; }
    table { width: 100%; border-collapse: collapse; }
    td, th { vertical-align: top; }

    /* Header band */
    .band { background: #121216; color: #fff; padding: 26px 40px 22px; margin-top: -28px; }
    .band .stripe { height: 6px; background: #DC1F26; }
    .logo-box { background: #fff; border-radius: 10px; padding: 8px 12px; display: inline-block; }
    .logo-box img { height: 58px; }
    .doc-title { font-size: 26px; font-weight: bold; font-style: italic; letter-spacing: 1px; text-transform: uppercase; text-align: right; }
    .doc-title span { color: #DC1F26; }
    .doc-meta { text-align: right; color: #B9BBC4; font-size: 9.5px; line-height: 1.6; margin-top: 4px; }
    .doc-meta b { color: #fff; }
    .red-rule { height: 6px; background: #DC1F26; }
    .red-rule-thin { height: 2px; background: #A3121A; }

    /* Blocks */
    .label { font-size: 8px; font-weight: bold; letter-spacing: 1.5px; text-transform: uppercase; color: #8A8C96; margin-bottom: 4px; }
    .box { border: 1px solid #E3E4E8; border-radius: 8px; padding: 12px 14px; }
    .strong { font-weight: bold; font-size: 11.5px; color: #121216; }
    .muted { color: #6B6E78; }
    .kv td { padding: 2.5px 0; }
    .kv td.k { color: #6B6E78; width: 42%; }
    .kv td.v { font-weight: bold; color: #121216; }

    /* Items */
    .items th { background: #121216; color: #fff; font-size: 8px; letter-spacing: 1px; text-transform: uppercase; text-align: left; padding: 8px 8px; }
    .items th.r, .items td.r { text-align: right; }
    .items td { padding: 9px 8px; border-bottom: 1px solid #ECEDF0; }
    .items tr.alt td { background: #F7F7F9; }
    .ref { font-family: "DejaVu Sans Mono", monospace; font-size: 8.5px; color: #8A8C96; }

    /* Totals */
    .totals td { padding: 5px 10px; }
    .totals .grand td { background: #DC1F26; color: #fff; font-size: 14px; font-weight: bold; padding: 10px; }
    .tag { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 8px; font-weight: bold; text-transform: uppercase; letter-spacing: .5px; }
    .tag-court { background: #FCE8E9; color: #DC1F26; }
    .tag-match { background: #EBF1FE; color: #2563EB; }

    /* Stamp */
    .stamp { display: inline-block; border: 3px solid #DC1F26; color: #DC1F26; border-radius: 8px; padding: 5px 16px; font-size: 20px; font-weight: bold; letter-spacing: 3px; transform: rotate(-8deg); }
    .stamp.dark { border-color: #121216; color: #121216; }

    .note { background: #F3F4F7; border-left: 4px solid #121216; border-radius: 6px; padding: 10px 12px; color: #4A4D57; line-height: 1.55; }

    /* Footer */
    .footer { position: fixed; bottom: -46px; left: 0; right: 0; height: 46px; }
    .keep { page-break-inside: avoid; }
    .footer .inner { background: #121216; color: #9A9CA6; font-size: 8.5px; padding: 12px 40px; }
    .footer .inner b { color: #fff; }
</style>
