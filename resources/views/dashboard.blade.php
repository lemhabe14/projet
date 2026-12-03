@extends('layouts.app')

@section('title', 'Tableau de bord')

@section('content')
    <div class="card">
        <h1 style="margin-top: 0;">Tableau de bord</h1>
        <p>Bienvenue, {{ auth()->user()->name }}.</p>
    </div>
@endsection
