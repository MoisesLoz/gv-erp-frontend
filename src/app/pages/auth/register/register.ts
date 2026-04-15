import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { CardModule } from 'primeng/card';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, InputTextModule, ButtonModule, MessageModule, CardModule],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  user = {
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    fullName: '',
    birthDate: '',
    address: '',
    phone: ''
  };

  registrationErrors: string[] = [];

  constructor(
    private readonly router: Router,
    private readonly authService: AuthService
  ) { }

  async onSubmit(form: NgForm) {
    this.registrationErrors = [];

    if (form.valid && this.validateCustomFields()) {
      try {
        const success = await this.authService.register(this.user);
        if (success) {
          this.router.navigate(['/auth/login']);
        } else {
          this.registrationErrors.push('No fue posible completar el registro.');
        }
      } catch (error: any) {
        if (error?.status === 409) {
          this.registrationErrors.push('El usuario o correo ya existe. Usa otro usuario o correo.');
        } else {
          this.registrationErrors.push('No fue posible completar el registro.');
        }
      }
    }
  }

  private validateCustomFields(): boolean {
    let isValid = true;

    // Validar contraseña (mínimo 10 caracteres con símbolos especiales)
    if (!this.isValidPassword(this.user.password)) {
      this.registrationErrors.push('La contraseña debe tener al menos 10 caracteres e incluir símbolos especiales (!@#$%^&*)');
      isValid = false;
    }

    // Validar confirmación de contraseña
    if (this.user.password !== this.user.confirmPassword) {
      this.registrationErrors.push('Las contraseñas no coinciden');
      isValid = false;
    }

    // Validar mayoría de edad
    if (!this.isAdult(this.user.birthDate)) {
      this.registrationErrors.push('Debe ser mayor de 18 años para registrarse');
      isValid = false;
    }

    // Validar teléfono (solo números)
    if (!this.isValidPhone(this.user.phone)) {
      this.registrationErrors.push('El número de teléfono debe contener solo números');
      isValid = false;
    }

    return isValid;
  }

  private isValidPassword(password: string): boolean {
    // Mínimo 10 caracteres y debe contener al menos un símbolo especial
    const specialChars = /[!@#$%^&*]/;
    return password.length >= 10 && specialChars.test(password);
  }

  private isAdult(birthDate: string): boolean {
    if (!birthDate) return false;

    const today = new Date();
    const birth = new Date(birthDate);
    const age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      return age - 1 >= 18;
    }

    return age >= 18;
  }

  private isValidPhone(phone: string): boolean {
    // Solo debe contener números y tener al menos 8 dígitos
    const phoneRegex = /^\d{8,}$/;
    return phoneRegex.test(phone);
  }
}
