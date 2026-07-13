<?php
include_once("../connections/connection.php");
session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Set Expenses</title>

<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
</style>
<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>



</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
               
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>

                                          <td width="78%" class="main_content">
                                                	
                                                    
                                            <table class="ui-corner-all" border="0" id='mid' style="margin-top:-3%;">
                                                    
                                               		  <tr class="me1">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">SET EXPENSES</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please enter expenses name</td> 
                                                </tr>
      <form name="frm" action="" method="post">
                                                            
        <tr>
          <td width="16%" class="gred">Expenses Name</td> <td colspan="2">
          <input type="text" size="50" name="exp_name" required = "required" />
          </td>
          </tr>
         
          <tr>
          <td width="16%" class="gred">Expenses Type</td> <td colspan="2">
          <select name="exp_type" required = "required">
          	<option value=""> -- Category --</option>
           
				 <?php
				  
				$termquery = mysql_query("SELECT ctid, category from schoolacc.expenses_cat order by category");
				while($termrow = mysql_fetch_array($termquery))
				{
			
			?>
            <option value="<?php  echo $termrow['ctid']; ?>"> <?php  echo $termrow['category']; ?> </option>
            
            <?php
				}
			?>
			
		
           
          </select>
          </td>
          </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td></td></tr>
          </form>           
                                              </table>
                                                
                                                
                                                
                                                
           <?php                                   
                                                
             if(isset($_POST['send']))
			 {
				$name = $_POST['exp_name']; 
				$type = $_POST['exp_type'];
				$check = mysql_query("SELECT * from schoolacc.st_expense WHERE expense ='$name'") or die(mysql_error());
				
				if(mysql_num_rows($check) ==1)
				{
					echo $name . " already exits in the database";  exit;
				}
				else
				{
					$query = mysql_query("insert into schoolacc.st_expense
										  (catid, expense) values('$type','$name')") or die(mysql_error());
					echo "Expenses type ". $name . " inserted successfully.";
				}
				 
			 }                               
                
				$qu_fetch = mysql_query("SELECT category, expense from schoolacc.st_expense as t1
										LEFT JOIN schoolacc.expenses_cat as t2 on t2.ctid = t1.catid") or die ("Database not connected")                       
             ?>                                
                 <table border="0">
            <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
            	<td>No. </td>
            	<td>Expenses category  </td>
                <td>Expenses   </td>
            </tr>
            
            <?php
			$numb = 1;
				while($rw_fetch = mysql_fetch_array($qu_fetch))
				{
					if($numb%2 ==1 )
					{
			?>
            <tr style="background-color:#DDD">
            <td> <?php  echo $numb;?> </td>
             <td> <?php  echo $rw_fetch['category'];?> </td>
             <td> <?php  echo $rw_fetch['expense'];?> </td>
             </tr>
           
            
            <?php
					}
				else if($numb%2 ==0 )
					{
			?>
            <tr style="background-color:#AAA">
            <td> <?php  echo $numb;?> </td>
             <td> <?php  echo $rw_fetch['category'];?> </td>
             <td> <?php  echo $rw_fetch['expense'];?> </td>
             </tr>
            
            
            <?php
					}
					$numb ++;
				}
				
			
			
			?>
            </table>                                 
                                                
                                            </td>
                                        
                                        </tr>
                      </table>
                                
                              
          </div><!--ends main content -->
                    
                   
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>