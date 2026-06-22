<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;

class UserController extends Controller
{
    /**
     * Retourne la liste des utilisateurs (techniciens) pour les selects.
     */
    public function index()
    {
        return User::select('id', 'name')->get();
    }
}
