<?php
	include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	 
	//get form variables
	$pid = $_POST['ppid'];
	
	$qu_fetch = mysql_query("SELECT t1.pid, t1.pdate, t1.amount, t1.expid, t2.expense from schoolacc.expenses_tb as t1
									left JOIN schoolacc.st_expense as t2 on t1.expid = t2.expid
									WHERE t1.pid = '$pid'") or die("Database not connected****");
	
	//get academic year
	$qu_yr = mysql_query("SELECT pid, payee, pvno, chequeno, pdate from schoolacc.payee
						WHERE pid = '$pid'")  or die("Database not connected !!");
	$rw_yr = mysql_fetch_array($qu_yr);
	
	$qu_am = mysql_query("SELECT sum(amount) as amt from schoolacc.expenses_tb WHERE pid = '$pid'") or die("No connection extabished!!!!!");
	$ft_am = mysql_fetch_array($qu_am);
	$ttt = $ft_am['amt'];
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>pv</title>
<style type="text/css">
.cent {
	text-align: center;
}
.cent {
	font-weight: bold;
	font-size: 20px;
	color: #006;
}
.fg {
	font-size: 12px;
}

.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.ltf {
	text-align: right;
}
.ltf {
	font-weight: bold;
}
</style>
</head>

<body>
<table width="95%" border="0" align="center" style="font-size:12; font-family:'Times New Roman', Times, serif"  >
  <tr>
    <td colspan="3" class="cent">JASIKAN ST. FRANCIS' COMPLEX SCHOOL</td>
  </tr>
  <tr>
    <td colspan="3" class="fg" ><table width="80%" border="0" align="center">
        <tr>
          <td width="21%" rowspan="4">
          <img src="../image/Jasikan Logo Logo 2.JPG" width="80" height="90" />
          </td>
          <td width="33%">Tel: +233-24911808</td>
          <td width="21%" align="left">P. O. Box 136</td>
          <td width="25%" rowspan="4">&nbsp;</td>
        </tr>
        <tr>
          <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+233-246504604</td>
          <td width="21%" align="left">Jasikan-Buem</td>
        </tr>
         <tr>
          <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+233-249230153</td>
          <td width="21%" align="left">V/R, Ghana</td>
        </tr>
         <tr>
          <td>Email:  </td>
          <td width="21%" align="left">&nbsp;</td>
        </tr>
        
    </table></td>
  </tr>
  <tr style="background-color:#006; color:#FFF; font-weight:bold; font-size:14px">
    <td colspan="3" align="center"  >
    PAYMENT VOUCHER</td>
  </tr>
 
  <tr>
    <td width="23%">&nbsp;</td>
    <td width="37%">&nbsp; </td>
    <td width="40%">&nbsp;</td>
  </tr>
  
   <tr>
    <td colspan="3" class="st">Name of Payee: &nbsp; <?php echo $rw_yr['payee']; ?></td>
  </tr>
   <tr>
    <td class="st">Cheque No:</td>
    <td > &nbsp; <?php echo $rw_yr['chequeno'];	?>
     </td>
    <td><strong>PV No. :</strong> <?php echo $rw_yr['pvno'];	?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp; </td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><table width="95%" border="1" cellspacing="0" cellpadding="0">
      <tr>
        <th width="11%" scope="col">S/N</th>
        <th width="25%" scope="col">Date</th>
        <th width="27%" scope="col">Detials/ Purpose</th>
        <th scope="col" >Amount (GH¢)</th>
      </tr>
      <?php
	  
	  	$numb = 1;
				while($rw_fetch = mysql_fetch_array($qu_fetch))
				{
	  ?>
      <tr>
        <td><?php   echo $numb;   ?></td>
        <td><?php    
						$yr = substr($rw_fetch['pdate'],0,4);
						$mt = substr($rw_fetch['pdate'],5,2);
						$dy = substr($rw_fetch['pdate'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
		?></td>
        <td><?php   echo $rw_fetch['expense'];  ?></td>
        <td width="37%" class="ltf"><?php  echo $rw_fetch['amount']; ?></td>
        
      </tr>
      <?php
	  		$numb++;
				}
	  ?>
      <tr>
        <td colspan="3">&nbsp;</td>
        <td class="ltf"><?php    echo $ttt;  ?></td>
      </tr>
    </table></td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp; </td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3" >I have received the amount of
    <?php
	
		// function to convert int to words
	$nwords = array("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", 30 => "thirty", 40 => "forty", 50 => "fifty", 60 => "sixty", 70 => "seventy", 80 => "eighty", 90 => "ninety" );
function int_to_words($x)
       {
           global $nwords;
           if(!is_numeric($x))
           {
               $w = '#';
           }else if(fmod($x, 1) != 0)
           {
               $w = '#';
           }else{
               if($x < 0)
               {
                   $w = 'minus ';
                   $x = -$x;
               }else{
                   $w = '';
               }
               if($x < 21)
               {
                   $w .= $nwords[$x];
               }else if($x < 100)
               {
                   $w .= $nwords[10 * floor($x/10)];
                   $r = fmod($x, 10);
                   if($r > 0)
                   {
                       $w .= '-'. $nwords[$r];
                   }
               } else if($x < 1000)
               {
                   $w .= $nwords[floor($x/100)] .' hundred';
                   $r = fmod($x, 100);
                   if($r > 0)
                   {
                       $w .= ' and '. int_to_words($r);
                   }
               } else if($x < 100000)
               {
                   $w .= int_to_words(floor($x/1000)) .' thousand';
                   $r = fmod($x, 1000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $w .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               } else {
                   $w .= int_to_words(floor($x/100000)) .' million';
                   $r = fmod($x, 100000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $word .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               }
           }
           return $w;
       }
		
		$words = ucwords(int_to_words($ttt));
	
			echo $words;
		?>
     Ghana cedis for the purpose above.</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"> ................................................................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp; </td>
    <td align="center">&nbsp;</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td align="right">Signature of Payee: </td>
    <td>.............................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp; </td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td>Approved by</td>
    <td colspan="2">Name: .......................................................................................................................................................</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp; </td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" align="center">  Managing Director</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp; </td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td>Certified by</td>
    <td colspan="2">...................................................................................................................................................................</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td colspan="2" align="center">Director of Finance </td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp; </td>
    <td align="center">&nbsp;</td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>