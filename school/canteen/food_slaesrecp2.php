<?php
	include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	//get form variables
	$receiptno = $_GET['recp'];
	
	
	$matquery = mysql_query("select t1.typid, sdate, amt, receiptno, t2.type_name from schoolmt.food_sales as t1
									left join schoolmt.food_type as t2 on t2.typid = t1.typid
									where t1.receiptno = '$receiptno' and t1.amt != 0") or die(mysql_error());
	
	//get academic year
	$qu_yr = mysql_query("SELECT year from schoolassess.current_session");
	$rw_yr = mysql_fetch_array($qu_yr);
	$scc = $rw_yr['year'];

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Food - Coupon</title>
<style type="text/css">
.cent {
	text-align: center;
}
.cent {
	font-weight: bold;
	font-size: 18px;
	color: #006;
}
.cent1 {
	font-weight: bold;
	font-size: 18px;
	color: #006;
	text-align:left;
}
.fg {
	font-size: 12px;
}


.st {
	font-weight: bold;  font-size:10.5;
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
<table width="76%" border="0" align="center" style="font-size:12; font-family:'Times New Roman', Times, serif"  >
  <tr>
    <td colspan="2" class="cent">ST. FOOD COUPON</td>
  </tr>
  <tr>
    <td colspan="2" class="fg" ><table width="96%" border="0" align="center">
        <tr>
          <td width="17%" rowspan="2"><img src="../image/Jasikan Logo Logo 2.JPG" width="75" height="75" />     </td>
          <td width="83%" height="41" style="background-color:#006; color:#FFF">
          Date: 
        
        <?php   
						$fdate = date('Y-m-d');
						$yr = substr($fdate,0,4);
						$mt = substr($fdate,5,2);
						$dy = substr($fdate,8,2);
						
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
						
						?><br/>
          </td>
        </tr>
        <tr>
          <td style="background-color:#006; color:#FFF">Receipt No.: <?php echo $receiptno; ?></td>
        </tr>
    </table></td>
  </tr>
  
  <tr>
    <td colspan="2"><table width="98%" border="1" cellspacing="0" cellpadding="0">
      <tr>
        <th width="41%" scope="col">Food Item</th>
        <th scope="col" >Amount</th>
      </tr>
      <?php
	  $tt = 0;
      	while($row_assess = mysql_fetch_array($matquery ))
		{
			$tt += $row_assess['amt'];
			$num = 1;
			if($num%2 ==1)
			{   
				
				
	?>
      <tr>
        <td> <?php  echo $row_assess['type_name'] ?> </td>
        <td width="59%" align="center" ><strong>
          <?php  echo $row_assess['amt']; ?>
        </strong></td>
        
      </tr>
        <?php
			}
			if($num%2 ==0)
			{
				
				
	?>
      <tr>
        <td>  <?php  echo $row_assess['type_name'] ?> </td>
        <td width="59%" align="center" ><strong>
          <?php  echo $row_assess['amt'] ?>
        </strong></td>
        </tr>
      
       <?php
			}
			$num++;
			
		}
	   ?>
       
       </tr>
  <tr>
    <td  class="cent1"></td>
    <td align="center"><strong> <?php  echo $tt; ?> </strong></td>
  </tr>
    </table>
  
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>